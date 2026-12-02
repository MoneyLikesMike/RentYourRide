import { useEffect, useState } from 'react';
import { Linking } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { ResetLinkSentArt } from '../components/illustrations/AuthResultArt';
import Button from '../components/ui/Button';
import ResultScreen from '../components/ui/ResultScreen';

export default function ResetLinkSentScreen() {
  const navigation = useNavigation();
  const [canOpenMail, setCanOpenMail] = useState(false);

  useEffect(() => {
    Linking.canOpenURL('message:').then(setCanOpenMail).catch(() => setCanOpenMail(false));
  }, []);

  const backToLogin = () => navigation.navigate('AuthScreen', { tab: 'login' });

  return (
    <ResultScreen
      title="Check your email"
      subtitle="If there's an account for that address, a reset link is on its way."
      illustration={<ResetLinkSentArt />}
      onBack={backToLogin}
    >
      {canOpenMail ? (
        <Button label="Open Mail" onPress={() => Linking.openURL('message:')} />
      ) : null}
      <Button label="Back to log in" variant="secondary" onPress={backToLogin} />
    </ResultScreen>
  );
}
