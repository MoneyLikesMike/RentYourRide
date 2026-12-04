import Button from '../components/ui/Button';
import ResultScreen from '../components/ui/ResultScreen';
import { Ionicons } from '@expo/vector-icons';
import { useThemeColors } from '../constants/theme';

export default function PhoneVerificationSuccessScreen({ onOk, navigation, phone }) {
  const colors = useThemeColors();
  const done = onOk || (() => navigation?.goBack?.());
  const shown = String(phone || '').trim();

  return (
    <ResultScreen
      title="Phone verified"
      subtitle={
        shown
          ? `Trip texts and codes go to ${shown}.`
          : "Trip texts and codes go to this number."
      }
      illustration={(
        <Ionicons name="checkmark-circle" size={120} color={colors.primary} />
      )}
      onBack={done}
    >
      <Button label="Done" onPress={done} />
    </ResultScreen>
  );
}