import { Component, type ReactNode } from 'react';

export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div className="screen">
          <div className="banner banner-error" role="alert">
            <span className="row-main">
              <strong>Folio can’t read its data.</strong> {this.state.error.message} Close and reopen the app. Private
              Browsing can’t save data, so turn it off if it’s on.
            </span>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
