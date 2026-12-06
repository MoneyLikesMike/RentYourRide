import { useLocation, useNavigate } from 'react-router-dom';
import StatePage from '../components/auth/StatePage';
import { Button } from '../components/ui';

/** Shown when the session can't be renewed. "Log in" returns to where the person was. */
export default function SessionExpiredPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const from = (location.state as { from?: string } | null)?.from ?? '/';
  return (
    <StatePage
      illustration="sessionExpired"
      title="Please log in again"
      text="You were signed out to keep your account safe."
      actions={
        <Button onClick={() => navigate('/login', { replace: true, state: { from } })}>Log in</Button>
      }
    />
  );
}
