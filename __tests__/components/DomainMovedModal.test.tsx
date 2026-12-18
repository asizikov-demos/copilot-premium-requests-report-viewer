import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { DomainMovedModal } from '@/components/DomainMovedModal';
import { isOriginalGitHubPagesDeployment } from '@/constants/deployment';

jest.mock('@/constants/deployment', () => ({
  ...jest.requireActual('@/constants/deployment'),
  isOriginalGitHubPagesDeployment: jest.fn(),
}));

const mockIsOriginal = jest.mocked(isOriginalGitHubPagesDeployment);

// Primer's Dialog observes its size; JSDOM has no ResizeObserver.
beforeAll(() => {
  global.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

describe('DomainMovedModal', () => {
  beforeEach(() => {
    window.localStorage.clear();
    mockIsOriginal.mockReset();
  });

  it('does not render outside the original GitHub Pages deployment', () => {
    mockIsOriginal.mockReturnValue(false);
    render(<DomainMovedModal />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('renders on the original GitHub Pages deployment with both actions', async () => {
    mockIsOriginal.mockReturnValue(true);
    render(<DomainMovedModal />);
    expect(await screen.findByRole('dialog', { name: 'This app has moved' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Stay here' })).toBeInTheDocument();
    const takeMeThere = screen.getByRole('button', { name: 'Take me there' });
    expect(takeMeThere.style.getPropertyValue('--button-primary-bgColor-rest')).toBe('var(--bgColor-accent-emphasis)');
  });

  it('closes on "Stay here" and stays dismissed on the next visit', async () => {
    mockIsOriginal.mockReturnValue(true);
    const user = userEvent.setup();
    const { unmount } = render(<DomainMovedModal />);
    await user.click(await screen.findByRole('button', { name: 'Stay here' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    unmount();
    render(<DomainMovedModal />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
