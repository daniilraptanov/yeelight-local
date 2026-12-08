import { registerRootComponent } from 'expo';
import { AppRegistry } from 'react-native';

import App from './src/App.tsx';
import { runSchedule, scheduleTaskName } from './src/application/scheduleTask.ts';

AppRegistry.registerHeadlessTask(scheduleTaskName, () => runSchedule);
registerRootComponent(App);
