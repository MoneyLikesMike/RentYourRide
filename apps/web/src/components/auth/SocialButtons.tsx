import { AppleLogoIcon, Button, GoogleLogoIcon } from '../ui';

type Props = {
  onApple: () => void;
  onGoogle: () => void;
  appleBusy?: boolean;
  googleBusy?: boolean;
  disabled?: boolean;
};

/** Apple (dark) over Google (secondary). Same labels on log in and sign up, as in the app. */
export default function SocialButtons({ onApple, onGoogle, appleBusy, googleBusy, disabled }: Props) {
  return (
    <div className="ui-auth__stack">
      <Button
        variant="dark"
        full
        icon={<AppleLogoIcon />}
        onClick={onApple}
        loading={appleBusy}
        disabled={disabled}
      >
        Continue with Apple
      </Button>
      <Button
        variant="secondary"
        full
        icon={<GoogleLogoIcon />}
        onClick={onGoogle}
        loading={googleBusy}
        disabled={disabled}
      >
        Continue with Google
      </Button>
    </div>
  );
}
