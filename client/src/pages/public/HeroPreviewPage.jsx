import { useNavigate } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import { HeroSection } from '../../components/HeroSection.jsx';
import { addToast } from '../../features/ui/toastSlice.js';

export default function HeroPreviewPage() {
  const navigate = useNavigate();
  const dispatch = useDispatch();

  const notifyDemo = (title, message) => {
    dispatch(addToast({ type: 'info', title, message }));
  };

  return (
    <HeroSection
      onSignIn={() => navigate('/login')}
      onGetStarted={() => navigate('/register')}
      onBookDemo={() =>
        notifyDemo('Demo request', 'Datacore v3.2 hospitality demo scheduling opened.')
      }
      onGetStartedNow={() => navigate('/register')}
    />
  );
}
