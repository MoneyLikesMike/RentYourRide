import { useNavigation } from '@react-navigation/native';
import { ResetLinkExpiredArt } from '../components/illustrations/AuthResultArt';
import Button from '../components/ui/Button';
import ResultScreen from '../components/ui/ResultScreen';

export default function ResetLinkExpiredScreen() {
  const navigation = useNavigation();
  const backToLogin = () => navigation.navigate('AuthScreen', { tab: 'login' });

  return (
    <ResultScreen
      title="Reset link expired"
      subtitle="Request a new one and use it soon after."
      illustration={<ResetLinkExpiredArt />}
      onBack={backToLogin}
    >
      <Button label="Send a new link" onPress={() => navigation.navigate('ForgotPasswordScreen')} />
      <Button label="Back to log in" variant="secondary" onPress={backToLogin} />
    </ResultScreen>
  );
}
