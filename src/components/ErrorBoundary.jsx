import React from 'react';

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error("Unhandled UI Crash:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FFF5EC] flex flex-col items-center justify-center p-6 text-center">
          <div className="w-16 h-16 rounded-full bg-red-100 text-red-600 flex items-center justify-center mb-4 text-2xl font-bold">
            ⚠️
          </div>
          <h2 className="text-xl font-black text-gray-900 mb-2">Something went wrong</h2>
          <p className="text-xs text-gray-600 max-w-sm mb-6 font-medium">
            The application encountered an unexpected error. Tap below to reload the station.
          </p>
          <button
            onClick={() => window.location.reload()}
            className="px-6 py-3 bg-[#E5601F] text-white font-bold rounded-2xl text-xs uppercase tracking-wider shadow-md hover:bg-orange-700 active:scale-95 transition-all"
          >
            Reload Page
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
