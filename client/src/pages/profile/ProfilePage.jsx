import { ChangePasswordCard } from '../../components/profile/ChangePasswordCard.jsx';
import { ProfileFormCard } from '../../components/profile/ProfileFormCard.jsx';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';

/**
 * Profile management page (`/profile`).
 */
export function ProfilePage() {
  useDocumentTitle('Profile');

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink-primary">
          Profile
        </h1>
        <p className="mt-1 text-sm text-ink-secondary">
          Manage your account details, display name, theme preference, and password.
        </p>
      </div>

      <ProfileFormCard />
      <ChangePasswordCard />
    </div>
  );
}

export default ProfilePage;
