import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { installRadioGroups } from './components/ui/radioGroups';
import './styles/fonts.css';
import './styles/tokens.css';
import './styles.css';
import './styles/auth.css';
import './styles/home.css';
import './styles/fyc.css';
import './styles/listing.css';
import './styles/footer.css';
import './styles/checkout.css';
import './styles/profile.css';
import './styles/payment-information.css';
import './styles/add-payment-modal.css';
import './styles/list-your-ride.css';
import './styles/referrals.css';
import './styles/messages.css';
import './styles/content-pages.css';
import './styles/search-time-picker.css';
import './styles/notifications.css';
import './styles/trips.css';
import './styles/motion.css';
import './styles/ui.css';
import './styles/illustrations.css';
import './styles/art-cf.css';
import './styles/auth-ui.css';
import './styles/home-ui.css';
import './styles/find-book.css';
import './styles/listing-book.css';
import './styles/checkout-book.css';
import './styles/scenes.css';
import './styles/trips-w3.css';
import './styles/marketing.css';
import './styles/account-w6.css';
import './styles/hosting-w5.css';

installRadioGroups();
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);
