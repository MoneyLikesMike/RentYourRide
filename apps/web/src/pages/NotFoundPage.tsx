import StatePage from '../components/auth/StatePage';
import { Button } from '../components/ui';

export default function NotFoundPage() {
  return (
    <StatePage
      footer
      illustration="notFound"
      title="This road doesn’t go anywhere"
      text="The page you’re looking for has moved or never existed."
      metaTitle="Page not found | Rent Your Ride"
      actions={
        <>
          <Button href="/">Back to home</Button>
          <Button variant="secondary" href="/find-your-car">
            Find a ride
          </Button>
        </>
      }
    />
  );
}
