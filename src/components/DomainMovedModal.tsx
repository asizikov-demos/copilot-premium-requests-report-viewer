'use client';

import { useEffect, useState, type CSSProperties } from 'react';
import { Dialog, Link, Text } from '@primer/react';

import { NEW_APP_URL, isOriginalGitHubPagesDeployment } from '@/constants/deployment';

const DISMISSED_STORAGE_KEY = 'domainMovedNoticeDismissed';

// Re-point Primer's primary button variables at the accent (blue) tokens so the
// call to action keeps Primer's sizing, focus ring and states.
const ACCENT_BUTTON_STYLE = {
  '--button-primary-bgColor-rest': 'var(--bgColor-accent-emphasis)',
  '--button-primary-bgColor-hover': 'color-mix(in srgb, var(--bgColor-accent-emphasis) 90%, black)',
  '--button-primary-bgColor-active': 'color-mix(in srgb, var(--bgColor-accent-emphasis) 80%, black)',
  '--button-primary-borderColor-rest': 'var(--borderColor-accent-emphasis)',
  '--button-primary-borderColor-hover': 'var(--borderColor-accent-emphasis)',
  '--button-primary-fgColor-rest': 'var(--fgColor-onEmphasis)',
} as CSSProperties;

function readDismissed(): boolean {
  try {
    return window.localStorage.getItem(DISMISSED_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function writeDismissed(): void {
  try {
    window.localStorage.setItem(DISMISSED_STORAGE_KEY, 'true');
  } catch {
    // Storage can be unavailable (e.g. privacy mode); the notice simply reappears next visit.
  }
}

export function DomainMovedModal() {
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    if (isOriginalGitHubPagesDeployment(window.location) && !readDismissed()) {
      // Browser-only check after the deterministic static-export render.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setIsOpen(true);
    }
  }, []);

  if (!isOpen) {
    return null;
  }

  const stayHere = () => {
    writeDismissed();
    setIsOpen(false);
  };

  const goToNewDomain = () => {
    window.location.assign(NEW_APP_URL);
  };

  const newHost = new URL(NEW_APP_URL).host;

  return (
    <Dialog
      title="This app has moved"
      onClose={stayHere}
      footerButtons={[
        { buttonType: 'default', content: 'Stay here', onClick: stayHere },
        {
          buttonType: 'primary',
          content: 'Take me there',
          onClick: goToNewDomain,
          autoFocus: true,
          style: ACCENT_BUTTON_STYLE,
        },
      ]}
    >
      <Text as="p" size="medium">
        The AI Usage Report Viewer now lives on its own domain:{' '}
        <Link href={NEW_APP_URL}>{newHost}</Link>. This GitHub Pages copy may stop receiving updates.
      </Text>
    </Dialog>
  );
}
