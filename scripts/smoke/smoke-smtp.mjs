// SMTP sending against a tiny SMTP server on this machine. No real mail leaves it.
import net from "node:net";

const PASSWORD = "abcdefghijklmnop";
const received = [];
const server = net.createServer((socket) => {
  let data = null;
  let buffer = "";
  const say = (line) => socket.write(`${line}\r\n`);
  say("220 test");
  socket.on("error", () => {});
  socket.on("data", (chunk) => {
    buffer += chunk;
    let end;
    while ((end = buffer.indexOf("\r\n")) >= 0) {
      const line = buffer.slice(0, end);
      buffer = buffer.slice(end + 2);
      if (data) {
        if (line === ".") {
          received.push(data.join("\n"));
          data = null;
          say("250 ok");
        } else data.push(line);
      } else if (/^EHLO/i.test(line)) socket.write("250-test\r\n250 AUTH PLAIN\r\n");
      else if (/^AUTH PLAIN/i.test(line)) {
        const pass = Buffer.from(line.split(" ")[2] || "", "base64").toString().split("\0")[2];
        say(pass === PASSWORD ? "235 ok" : "535 bad credentials");
      } else if (/^DATA/i.test(line)) {
        data = [];
        say("354 go");
      } else say("250 ok");
    }
  });
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));

for (const key of ["RESEND_API_KEY", "MAIL_WEBHOOK_URL", "MAIL_FROM"]) delete process.env[key];
Object.assign(process.env, {
  SMTP_HOST: "127.0.0.1",
  SMTP_PORT: String(server.address().port),
  SMTP_USER: "sender@example.test",
});

let fail = 0;
function check(name, ok, extra) {
  if (!ok) fail += 1;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${!ok && extra !== undefined ? ` - ${JSON.stringify(extra)}` : ""}`);
}
const mail = { to: "owner@example.test", subject: "Confirm your email", body: "Hello owner" };

process.env.SMTP_PASS = "abcd efgh ijkl mnop";
const good = await import("../../server/mail.js?good");
check("smtp counts as configured", good.mailStatus().configured && good.mailStatus().provider === "smtp", good.mailStatus());
const sent = await good.sendMail(mail);
check("mail is sent, spaces in the app password are ignored", sent.sent === true, sent);
check(
  "mail has the right sender, receiver and text",
  /From: Silveri Connect <sender@example\.test>/.test(received[0]) && /To: owner@example\.test/.test(received[0]) && received[0].includes("Hello owner"),
  received[0]
);

process.env.SMTP_PASS = "wrong";
const bad = await import("../../server/mail.js?bad");
const refused = await bad.sendMail(mail);
check("wrong password is reported, not thrown", refused.sent === false && /app password/.test(refused.error), refused);
check("the password is never in the answer", !JSON.stringify(refused).includes("wrong"), refused);

process.env.SMTP_PASS = "";
const off = await import("../../server/mail.js?off");
check("no password means draft mode", off.mailStatus().configured === false);

console.log(fail ? `\n${fail} failed` : "\nAll passed");
process.exit(fail ? 1 : 0);
