import { fireEvent, render, screen, within } from '@testing-library/react';
import { axe } from 'jest-axe';
import { Provider } from 'react-redux';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { createAppStore } from '../src/app/store.js';
import { HeroSection } from '../src/components/HeroSection.jsx';
import HeroPreviewPage from '../src/pages/public/HeroPreviewPage.jsx';

describe('HeroSection & HeroPreviewPage', () => {
  test('renders opaque fullscreen video, navbar items, tagline pill, serif headline, and CTAs cleanly with jest-axe', async () => {
    const onSignIn = jest.fn();
    const onGetStarted = jest.fn();
    const onBookDemo = jest.fn();
    const onGetStartedNow = jest.fn();

    const { container } = render(
      <HeroSection
        onSignIn={onSignIn}
        onGetStarted={onGetStarted}
        onBookDemo={onBookDemo}
        onGetStartedNow={onGetStartedNow}
      />,
    );

    const video = container.querySelector('video');
    expect(video).toBeInTheDocument();
    expect(video).toHaveAttribute('autoplay');
    expect(video).toHaveAttribute('loop');
    expect(video).toHaveAttribute('playsinline');
    expect(video.muted).toBe(true);
    expect(video.className).toContain('min-h-screen');
    expect(video.className).toContain('object-cover');

    const source = video.querySelector('source');
    expect(source).toHaveAttribute(
      'src',
      'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260210_031346_d87182fb-b0af-4273-84d1-c6fd17d6bf0f.mp4',
    );

    const logoPath = container.querySelector('header svg path');
    expect(logoPath).toHaveAttribute('fill', '#ffffff');
    expect(logoPath.getAttribute('d')).toContain('M1.04356 6.35771L13.6437 0.666504');

    expect(screen.getByRole('link', { name: 'Home' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Reviews' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Contact us' })).toBeInTheDocument();

    const servicesBtn = screen.getByRole('button', { name: /services/i });
    fireEvent.click(servicesBtn);
    expect(servicesBtn).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('menu')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('menuitem', { name: /luxury hotels/i }));
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();

    expect(screen.getByText('New')).toBeInTheDocument();
    expect(screen.getByText('Say Hello to Datacore v3.2')).toBeInTheDocument();

    const heading = screen.getByRole('heading', { level: 1 });
    expect(heading).toHaveTextContent(/book your perfect stay instantly\s*and\s*hassle-free/i);
    expect(heading.querySelector('em')).toHaveTextContent('and');

    expect(
      screen.getByText(
        /discover handpicked hotels, resorts, and stays across your favorite destinations/i,
      ),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));
    fireEvent.click(screen.getByRole('button', { name: 'Get Started' }));
    fireEvent.click(screen.getByRole('button', { name: 'Book a Free Demo' }));
    fireEvent.click(screen.getByRole('button', { name: 'Get Started Now' }));

    expect(onSignIn).toHaveBeenCalledTimes(1);
    expect(onGetStarted).toHaveBeenCalledTimes(1);
    expect(onBookDemo).toHaveBeenCalledTimes(1);
    expect(onGetStartedNow).toHaveBeenCalledTimes(1);

    const audit = await axe(container);
    expect(audit).toHaveNoViolations();
  });

  test('toggles mobile overlay menu cleanly and closes via close button or Escape', async () => {
    render(<HeroSection />);

    fireEvent.click(screen.getByRole('button', { name: /open navigation menu/i }));
    const dialog = screen.getByRole('dialog', { name: /mobile navigation menu/i });
    expect(dialog).toBeInTheDocument();
    expect(within(dialog).getByRole('link', { name: 'Reviews' })).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /open navigation menu/i }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /close navigation menu/i }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  test('HeroPreviewPage integrates cleanly inside Router at /hero', () => {
    const store = createAppStore();
    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/hero']}>
          <Routes>
            <Route path="/hero" element={<HeroPreviewPage />} />
            <Route path="/login" element={<p>Login Route</p>} />
          </Routes>
        </MemoryRouter>
      </Provider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));
    expect(screen.getByText('Login Route')).toBeInTheDocument();
  });
});
