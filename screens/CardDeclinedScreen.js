import { Linking } from 'react-native';
import Button from '../components/ui/Button';
import ResultScreen from '../components/ui/ResultScreen';
import StateArt from '../components/states/StateArt';

const DEFAULT = "Your bank didn't approve this payment. Try another card.";

export default function CardDeclinedScreen({ navigation, route }) {
  const message = route?.params?.message || DEFAULT;
  return (
    <ResultScreen
      hideBack
      title="Card declined"
      subtitle={message}
      illustration={<StateArt name="card-outline" />}
    >
      <Button
        label="Use another card"
        onPress={() => {
          if (route?.params?.addCard) navigation.replace('AddCardScreen');
          else navigation.goBack();
        }}
      />
      <Button label="Try again" variant="secondary" onPress={() => navigation.goBack()} />
    </ResultScreen>
  );
}

export function openCardDeclined(navigation, err, { addCard = true } = {}) {
  const message = String(err?.message || '');
  const declined = /declined|enough money|has expired|didn't approve|didn’t approve/i.test(message);
  if (!declined) return false;
  navigation.navigate('CardDeclinedScreen', {
    message: /enough money|has expired/i.test(message) ? message : DEFAULT,
    addCard,
  });
  return true;
}

export function openStore() {
  return Linking.openURL('https://apps.apple.com/us/app/rent-your-ride/id1495074000');
}
