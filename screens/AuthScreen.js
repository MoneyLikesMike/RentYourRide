import SignUpScreen from './SignUpScreen';
import LoginScreen from './LoginScreen';

/**
 * One route for both screens. `params.tab` is 'signup' or 'login'.
 * There is no tab toggle.
 */
export default function AuthScreen({ route }) {
  const tab = route?.params?.tab === 'signup' ? 'signup' : 'login';
  if (tab === 'signup') return <SignUpScreen />;
  return <LoginScreen />;
}
