import { Link } from '@primer/react';

import { formatUsageAccount } from '@/utils/formatters';

interface UserDetailButtonProps {
  account: { user: string; userKey?: string; userId?: string; appClientId?: string };
  onSelectUser: (key: string) => void;
}

export function UserDetailButton({ account, onSelectUser }: UserDetailButtonProps) {
  const name = formatUsageAccount(account);

  return (
    <Link
      as="button"
      type="button"
      onClick={() => onSelectUser(account.userKey ?? account.user)}
      title={`View details for ${name}${account.userId ? ` (user ID ${account.userId})` : ''}`}
    >
      {name}
    </Link>
  );
}
