import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

export class AppErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Play-TV:', error, info.componentStack);
  }

  render(): ReactNode {
    if (this.state.error) {
      return (
        <div
          style={{
            minHeight: '100vh',
            padding: '2rem',
            background: '#070708',
            color: '#f5f7fa',
            fontFamily: 'system-ui, sans-serif',
          }}
        >
          <h1 style={{ fontSize: '1.25rem' }}>Não foi possível abrir o Play-TV</h1>
          <p style={{ color: '#9aa1ab', marginTop: '0.75rem' }}>
            Recarregue a página. Se continuar, no console do browser (F12) limpe o armazenamento local:
          </p>
          <pre
            style={{
              marginTop: '1rem',
              padding: '1rem',
              background: '#111',
              borderRadius: '8px',
              overflow: 'auto',
              fontSize: '0.85rem',
            }}
          >
            localStorage.removeItem('playtv_catalog_v1'); location.reload();
          </pre>
        </div>
      );
    }
    return this.props.children;
  }
}