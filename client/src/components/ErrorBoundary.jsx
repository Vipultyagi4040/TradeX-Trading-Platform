import { Component } from 'react';

export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: '' };
    this.handleReset = this.handleReset.bind(this);
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      message: error?.message || 'Unexpected rendering error occurred',
    };
  }

  handleReset() {
    this.setState({ hasError: false, message: '' });
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="mx-auto my-8 max-w-lg rounded-xl border border-loss-border bg-loss-surface backdrop-blur-md p-6 text-content-primary shadow-sm"
        >
          <h2 className="text-lg font-semibold text-loss-text">Unable to load this section</h2>
          <p className="mt-2 text-sm text-content-secondary">{this.state.message}</p>
          <button
            type="button"
            onClick={this.handleReset}
            className="mt-4 rounded-xl bg-loss px-4 py-2 text-sm font-semibold text-white hover:opacity-90 transition-opacity"
          >
            Try again
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
