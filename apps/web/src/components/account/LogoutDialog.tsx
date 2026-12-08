import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { trackEvent } from '../../utils/analytics';
import { Button, Dialog } from '../ui';

type Props = {
  open: boolean;
  onClose: () => void;
};

export default function LogoutDialog({ open, onClose }: Props) {
  const { signOut } = useAuth();
  const navigate = useNavigate();

  return (
    <Dialog open={open} onClose={onClose} title="Log out?">
      <div className="acct-dialog">
        <p>Log back in anytime with Apple, Google or email.</p>
        <div className="acct-actions">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={() => {
              trackEvent('logout');
              signOut();
              onClose();
              navigate('/');
            }}
          >
            Log out
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
