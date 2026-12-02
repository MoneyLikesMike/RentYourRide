/** Where a signed-in person should be, from the flags the server stores. */
export function signupRoute(user) {
  if (!user) return 'welcome';
  if (user.termsAcceptedAt === null) return 'terms';
  if (user.onboardingCompletedAt === null) return 'phone';
  return 'home';
}
