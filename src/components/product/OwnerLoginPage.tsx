import { LoginPage } from "./LoginPage";

/**
 * Owner sign-in route. Renders the same selector-based login page (Admin/Owner)
 * with Owner preselected so /owner/login and /login stay consistent.
 */
export function OwnerLoginPage() {
  return <LoginPage defaultRole="owner" />;
}
