import { render, screen } from '@testing-library/react';
import App from '../src/App.jsx';

describe('client skeleton smoke test', () => {
  test('renders TradeX heading and paper-trading disclaimer', () => {
    render(<App />);
    expect(screen.getByRole('heading', { name: /tradex/i })).toBeInTheDocument();
    expect(screen.getByText(/paper trading — simulated data only/i)).toBeInTheDocument();
  });
});
