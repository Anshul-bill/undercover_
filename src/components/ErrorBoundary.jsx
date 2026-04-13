import React from 'react';
import { useGameStore } from '../store/gameStore.js';

class ErrorBoundaryInner extends React.Component {
    constructor(props) {
        super(props);
        this.state = { hasError: false };
    }

    static getDerivedStateFromError() {
        return { hasError: true };
    }

    render() {
        if (this.state.hasError) {
            return (
                <div
                    className="fixed inset-0 flex flex-col items-center justify-center p-6"
                    style={{ background: 'var(--bg-base)', color: 'var(--text-primary)' }}
                >
                    <h2 className="font-heading text-xl mb-4">Something went wrong</h2>
                    <p className="font-body text-sm mb-6" style={{ color: 'var(--text-secondary)' }}>
                        An unexpected error occurred.
                    </p>
                    <button
                        onClick={() => {
                            useGameStore.getState().resetGame();
                            this.setState({ hasError: false });
                        }}
                        className="px-6 py-3 rounded-lg font-heading text-lg cursor-pointer"
                        style={{
                            background: 'var(--bg-elevated)',
                            border: '2px solid var(--border-strong)',
                            color: 'var(--text-primary)',
                        }}
                    >
                        RESTART
                    </button>
                </div>
            );
        }

        return this.props.children;
    }
}

export default ErrorBoundaryInner;
