import { Component, ErrorInfo, ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Application boundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#FAFAFA] p-6 text-[#111113]">
          <div className="w-full max-w-md rounded-2xl border border-[#E4E4E7] bg-white p-8 text-center">
            <h1 className="font-display text-xl font-semibold">
              Something went wrong
            </h1>
            <p className="mt-2 text-sm text-[#52525B]">
              We ran into an issue loading part of ShopNexa GH. Please reload
              the page and try again.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 h-10 cursor-pointer rounded-lg bg-[#0C4A32] px-5 text-sm font-medium text-white hover:bg-[#083523]"
            >
              Reload store
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
