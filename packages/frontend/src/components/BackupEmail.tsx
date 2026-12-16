import { useClerk, useUser } from '@clerk/clerk-react';
import { needsBackupEmail } from '@/lib/relayEmail';

export default function BackupEmail() {
  const { user } = useUser();
  const clerk = useClerk();
  if (!user || !needsBackupEmail(user.emailAddresses)) return null;

  return (
    <aside aria-label="Apple sign-in" className="mt-5 rounded-xl border border-border-light bg-background-secondary p-4 text-left">
      <h2 className="font-semibold">Keep access to your progress</h2>
      <p className="mt-1 max-w-prose text-sm leading-relaxed text-muted-foreground">
        Your Apple account hides your email. Before sign-in changes, open your profile and select
        {' '}<strong className="text-white">Add email address</strong>. Verify an inbox you can access.
        Keep your Apple address on this account.
      </p>
      <button type="button" className="btn-secondary mt-3" onClick={() => clerk.openUserProfile()}>
        Open profile
      </button>
    </aside>
  );
}
