export function launcherAction(url) {
  switch (url) {
    case 'bwise://shortcut/add-book':
    case 'bwise://new-book':
      return 'add_book';
    case 'bwise://shortcut/add-wishlist':
    case 'bwise://wishlist-book':
      return 'add_wishlist';
    case 'bwise://shortcut/scan-isbn':
    case 'bwise://scan-isbn':
      return 'scan_isbn';
    default:
      return null;
  }
}

export async function listenForShortcuts(app, open, onError) {
  let receivedShortcut = false;
  const listener = await app.addListener('appUrlOpen', ({ url }) => {
    const action = launcherAction(url);
    if (!action) return;
    receivedShortcut = true;
    open(action);
  });

  // Capacitor can replay the cold-start VIEW intent to the new listener.
  // Prefer the event when it arrived during registration or the launch query.
  try {
    const launch = await app.getLaunchUrl();
    const action = launcherAction(launch?.url);
    if (action && !receivedShortcut) open(action);
  } catch (error) {
    onError(error);
  }
  return listener;
}
