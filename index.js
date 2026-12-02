import { AppRegistry, LogBox, ScrollView, FlatList } from 'react-native';

if (typeof __DEV__ !== 'undefined' && __DEV__) {
  LogBox.ignoreAllLogs();
}

import App from './App';

if (ScrollView.defaultProps == null) {
  ScrollView.defaultProps = {};
}
ScrollView.defaultProps.keyboardShouldPersistTaps = 'handled';
ScrollView.defaultProps.keyboardDismissMode = 'on-drag';

if (FlatList.defaultProps == null) {
  FlatList.defaultProps = {};
}
FlatList.defaultProps.keyboardShouldPersistTaps = 'handled';
FlatList.defaultProps.keyboardDismissMode = 'on-drag';

AppRegistry.registerComponent('main', () => App);
