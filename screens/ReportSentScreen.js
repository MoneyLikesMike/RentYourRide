import Button from '../components/ui/Button';
import Celebration from '../components/ui/Celebration';
import ReportSentArt from '../components/illustrations/ReportSentArt';

export default function ReportSentScreen({ navigation }) {
  return (
    <Celebration
      onClose={() => navigation.navigate('MainTabs', { screen: 'RentalManagerScreen' })}
      scene={<ReportSentArt />}
      title="Report sent"
      subtitle="We’ve shared it with the guest and our support team. Updates will come in Messages."
    >
      <Button label="Done" onPress={() => navigation.navigate('MainTabs', { screen: 'RentalManagerScreen' })} />
    </Celebration>
  );
}
