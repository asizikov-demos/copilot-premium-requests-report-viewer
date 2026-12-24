import { act, fireEvent, render, screen } from '@testing-library/react';

import { ViewBoundary } from '@/components/analysis/ViewBoundary';
import { lazyComponent } from '@/navigation/lazyComponent';

function Loaded() {
  return <p>Section loaded</p>;
}

function loaderFailing(times: number) {
  let calls = 0;
  const load = jest.fn(() => (++calls <= times ? Promise.reject(new Error('404')) : Promise.resolve(Loaded)));
  return load;
}

describe('lazyComponent', () => {
  let consoleError: jest.SpyInstance;

  beforeEach(() => {
    consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => consoleError.mockRestore());

  it('shows a download error once and downloads again on retry', async () => {
    const load = loaderFailing(1);
    const Section = lazyComponent(load);
    await act(async () => { render(<ViewBoundary label="Insights"><Section /></ViewBoundary>); });

    const banner = await screen.findByText('Could not load Insights');
    expect(load).toHaveBeenCalledTimes(1);
    expect(banner.closest('[tabindex="-1"]')).toHaveFocus();

    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Try again' })); });
    expect(await screen.findByText('Section loaded')).toBeInTheDocument();
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('renders without suspending once preloaded', async () => {
    const Section = lazyComponent(loaderFailing(0));
    await act(() => Section.preload());

    render(<ViewBoundary label="Users"><Section /></ViewBoundary>);
    expect(screen.getByText('Section loaded')).toBeInTheDocument();
  });

  it('tries again after a failed background download', async () => {
    const load = loaderFailing(1);
    const Section = lazyComponent(load);
    await act(() => Section.preload());

    await act(async () => { render(<ViewBoundary label="Models"><Section /></ViewBoundary>); });
    expect(await screen.findByText('Section loaded')).toBeInTheDocument();
    expect(load).toHaveBeenCalledTimes(2);
  });
});
