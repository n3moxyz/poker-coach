// Only the isolated demo build resolves Clerk to this module.
const user = { id: 'new-' + import.meta.env.VITE_DEMO_USER, firstName: 'Alex', fullName: 'Alex' };
export const ClerkProvider = ({ children }) => children;
export const SignedIn = ClerkProvider;
export const SignedOut = () => null;
export const SignIn = SignedOut;
export const UserButton = () => <span className="text-sm text-gold">Local demo</span>;
export const useUser = () => {
  const relay = sessionStorage.getItem('fixture-relay');
  const emailAddresses = relay
    ? [{ emailAddress: 'alex@privaterelay.appleid.com', verification: { status: 'verified' } }]
    : [];
  if (relay === 'verified') emailAddresses.push({ emailAddress: 'alex@example.org', verification: { status: 'verified' } });
  return { user: { ...user, emailAddresses } };
};
export const useClerk = () => ({ openUserProfile: () => sessionStorage.setItem('fixture-profile', 'open') });
export const useAuth = () => ({
  userId: user.id, isSignedIn: true, isLoaded: true, getToken: async () => import.meta.env.VITE_DEMO_USER,
});
