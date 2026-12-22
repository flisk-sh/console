// The rows of the account menu. Every row has an icon, and "Delete my data" only asks: the dialog in App.jsx deletes.
import { ArrowRightStartOnRectangleIcon, ArrowsRightLeftIcon, ComputerDesktopIcon, MoonIcon, SunIcon, TrashIcon, UserCircleIcon } from '@heroicons/react/24/outline';

const SCHEMES = [['system', 'Same as my computer', ComputerDesktopIcon], ['light', 'Light', SunIcon], ['dark', 'Dark', MoonIcon]];

export const accountMenu = ({ me, scheme, setScheme, openAccount, switchAccount, signOut, askDelete }) => [
  { type: 'section', title: 'Appearance', items: SCHEMES.map(([id, label, icon]) => ({ icon, label: `${label}${scheme === id ? ' (now)' : ''}`, onClick: () => setScheme(id) })) },
  ...(me ? [{ type: 'section', title: 'Account', items: [
    { icon: UserCircleIcon, label: 'Flisk Account', onClick: openAccount },
    { icon: ArrowsRightLeftIcon, label: 'Switch account', onClick: switchAccount },
    { icon: ArrowRightStartOnRectangleIcon, label: 'Sign out', onClick: signOut },
    { icon: TrashIcon, variant: 'destructive', label: 'Delete my data…', onClick: askDelete },
  ] }] : []),
];
