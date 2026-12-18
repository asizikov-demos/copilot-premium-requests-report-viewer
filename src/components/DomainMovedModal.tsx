'use client';

import { useEffect, useState } from 'react';
import { Dialog, Link, Text } from '@primer/react';

import { NEW_APP_URL, isOriginalGitHubPagesDeployment } from '@/constants/deployment';

import styles from './DomainMovedModal.module.css';

const DISMISSED_STORAGE_KEY = 'domainMovedNoticeDismissed';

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
          className: styles.accentButton,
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
