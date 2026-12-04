import ResultScreen from '../components/ui/ResultScreen';
import StateArt from '../components/states/StateArt';
import Button from '../components/ui/Button';
import { useListings } from '../context/ListingsContext';
import { startListRideFlow } from '../utils/verificationGates';

export default function PayoutEmptyStateScreen({ navigation }) {
  const { canUseListingsHub } = useListings();
  return (
    <ResultScreen
      onBack={() => navigation.goBack()}
      title="No payouts yet"
      subtitle="List a ride and your earnings will show up here."
      illustration={<StateArt name="wallet-outline" />}
    >
      <Button
        label="List your ride"
        onPress={() => startListRideFlow(navigation, { canUseListingsHub })}
      />
    </ResultScreen>
  );
}
