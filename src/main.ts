import { createApp } from 'vue'
import { registerPlugins } from '@/plugins'
import { LocalStorage, AppConfig, AppState, LogLevel, EScope, Statistics, appStateSymbol, appConfigSymbol } from "@christianriedl/utils"; 
import { Logger } from './logger';
import { HealthCheck } from './healthCheck';
import { Rest, OAuth, Authorize, DummyOAuth, authorizeSymbol } from "@christianriedl/rest";
import { LoggerService, getLoggerServicesSymbol } from "@christianriedl/logger";
import type { ILoggerService } from "@christianriedl/logger";
import { SmartHomeService, SmartHomeDb, sensorsStateSymbol, sensorCommandsSymbol } from '@christianriedl/smarthome';
import { MediaServiceBin, getMediaSymbol } from '@christianriedl/media';

import App from './App.vue';

const root = 'admin';
const accessTokenUrl = "https://www.christian-riedl.com/identity4/connect/token";
const smartHomeUrl = "https://www.christian-riedl.com/smarthome/";
const mediaUrl = "https://www.christian-riedl.com/media/";
const storage = new LocalStorage('admin');
const loggerDefault = new Logger('default', LogLevel.Trace);
const logRestError = true;
const appConfig = new AppConfig(storage);
const appState = new AppState(loggerDefault);
const browser = appState.setBrowser(window);
const statistics = new Statistics();

// Initialize
const allScopes: EScope = EScope.Stock * 2 - 1;
appConfig.add("user", "User Mail Address", '', true, allScopes);
appConfig.add("name", "User Name", 'Christian', true, allScopes);
appConfig.add("user", "User Mail Address", '', true, allScopes);
appConfig.load();

let mode: RequestMode = location.hostname == "www.christian-riedl.com" ? "same-origin" : "cors";

// Authorize
const authorize = new Authorize(smartHomeUrl, storage, appConfig, appState, mode, loggerDefault);

// Smarthome API
const smartHomeDb = new SmartHomeDb(loggerDefault, root + "_sensors");
const smartHomeOauth = new OAuth(accessTokenUrl, mode, storage, loggerDefault, "smarthome", "smarthome_service", authorize.secretSmarthome);
const smartHomeRest = new Rest(smartHomeUrl, mode, smartHomeOauth, loggerDefault, logRestError);
const smartHomeService = new SmartHomeService(smartHomeRest, smartHomeDb, statistics, 10000, false, false, false, false, 0, loggerDefault);

// Media API
const mediaStorage = new LocalStorage(root + "_media");   // Collision with smarthome oauth !!!!
const mediaOAuth = new OAuth(accessTokenUrl, mode, mediaStorage, loggerDefault, "media", "media_service", authorize.secretMedia);
const mediaRest = new Rest(mediaUrl, mode, mediaOAuth, loggerDefault, logRestError);
const mediaService = new MediaServiceBin(mediaRest, appConfig.user, statistics, false, false, 0, loggerDefault);

// LoggerService
const loggerServices: ILoggerService[] = [];
const dummyOauth = new DummyOAuth();
const smartHomeLoggerRest = new Rest(smartHomeUrl + "apilogger/", smartHomeOauth.mode, smartHomeOauth, loggerDefault, logRestError);
const mediaLoggerRest = new Rest(mediaUrl + "apilogger/", mediaOAuth.mode, mediaOAuth, loggerDefault, logRestError);
const pwaLoggerRest = new Rest("https://www.christian-riedl.com/nextpwa/apilogger/", mode, dummyOauth, loggerDefault, logRestError);
const photosLoggerRest = new Rest("https://www.christian-riedl.com/photos/apilogger/", mode, dummyOauth, loggerDefault, logRestError);
const identityLoggerRest = new Rest("https://www.christian-riedl.com/identity4/apilogger/", mode, dummyOauth, loggerDefault, logRestError);
loggerServices.push(new LoggerService("SmartHome", smartHomeLoggerRest, loggerDefault, false, "SmartHomeCore"));
loggerServices.push(new LoggerService("Media", mediaLoggerRest, loggerDefault, false, "MediaCore"));
loggerServices.push(new LoggerService("PWAServer", pwaLoggerRest, loggerDefault, false));
loggerServices.push(new LoggerService("PhotoServer", photosLoggerRest, loggerDefault, false));
if (mode == 'same-origin')
    loggerServices.push(new LoggerService("Identity", identityLoggerRest, loggerDefault, false, "IdentityDuende"));

const birdAppRest = new Rest("https://www.christian-riedl.com/birdapp/", mode, dummyOauth, loggerDefault, logRestError);

const healthRest = new Rest(authorize.healthCheckUrl, "cors", dummyOauth, loggerDefault);
const healthCheck = new HealthCheck(healthRest, authorize.healthCheckKey);

// Create vue App
const app = createApp(App);
registerPlugins(app);

// Provide functions
app.provide(appStateSymbol, appState);
app.provide(appConfigSymbol, appConfig);
app.provide(authorizeSymbol, authorize);
app.provide(sensorsStateSymbol, smartHomeService);
app.provide(sensorCommandsSymbol, smartHomeService);
app.provide(getMediaSymbol, () => mediaService);
app.provide(getLoggerServicesSymbol, () => loggerServices);

app.provide("birdAppRest", birdAppRest);
if (mode == 'cors') {
    const identityRest = new Rest("https://www.christian-riedl.com/identity4/", mode, dummyOauth, loggerDefault, logRestError);
    app.provide("identityRest", identityRest);
}
app.provide("healthCheck", healthCheck);

app.config.errorHandler = (err, instance, info) => {
  loggerDefault.error("Vue: " + info);
};
app.config.warnHandler = (err, instance, trace) => {
  loggerDefault.warning("Vue: " + trace);
};

app.mount('#app')
