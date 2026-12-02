import { useWindowDimensions, View } from 'react-native';
import { PasswordChangedArt } from '../components/illustrations/AuthResultArt';
import Button from '../components/ui/Button';
import ResultScreen from '../components/ui/ResultScreen';

export default function PasswordChangeSuccessScreen({ navigation }) {
  const { height } = useWindowDimensions();

  return (
    <View style={{ height }}>
      <ResultScreen
        title="Password changed"
        subtitle="Use it next time you log in."
        illustration={<PasswordChangedArt />}
        onBack={() => navigation.goBack()}
      >
        <Button label="Done" onPress={() => navigation.goBack()} />
      </ResultScreen>
    </View>
  );
}
