// Resolve the name FamPocket should show for a user.
// A custom display_name (set in Settings) takes precedence; otherwise fall
// back to the Google account full_name. Never identify users by this value â€”
// it is for display only; use the user id for any matching.
export function getDisplayName(user) {
  const custom = user?.display_name?.trim();
  if (custom) return custom;
  return user?.full_name || '';
}