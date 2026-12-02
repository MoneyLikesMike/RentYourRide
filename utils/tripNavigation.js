/**
 * Back from a trip stays inside the Trips stack.
 * goBack() on an empty stack bubbles to the tab bar and switches to Explore.
 */

export function backFromTrip(navigation) {
  const state = navigation.getState?.();
  if (state?.type === 'stack' && state.index > 0) {
    navigation.pop();
    return;
  }
  const current = state?.routes?.[state.index]?.name;
  if (state?.routeNames?.includes('RentalManagerScreen') && current && current !== 'RentalManagerScreen') {
    navigation.popTo('RentalManagerScreen');
    return;
  }
  const parent = navigation.getParent?.();
  if (parent?.getState?.()?.type === 'tab') {
    parent.navigate('RentalManagerScreen', {
      screen: 'RentalManagerScreen',
      initial: false,
    });
    return;
  }
  navigation.navigate('MainTabs', {
    screen: 'RentalManagerScreen',
    params: { screen: 'RentalManagerScreen', initial: false },
  });
}

/** Open a trip screen with the Trips list kept underneath, so Back can return to it. */
export function openTripScreen(navigation, screen, params) {
  navigation.navigate('MainTabs', {
    screen: 'RentalManagerScreen',
    params: { screen, params, initial: false },
  });
}
