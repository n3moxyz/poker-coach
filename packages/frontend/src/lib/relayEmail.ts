type AccountEmail = {
  emailAddress: string;
  verification: { status: string | null } | null;
};

// This controls a reminder only. Account linking always requires a separate server-side check.
export function needsBackupEmail(addresses: AccountEmail[]) {
  const relay = (email: AccountEmail) => email.emailAddress.toLowerCase().endsWith('@privaterelay.appleid.com');
  return addresses.some(relay) && !addresses.some(email =>
    !relay(email) && email.verification?.status === 'verified' &&
    !/\+clerk_test@/i.test(email.emailAddress)
  );
}
