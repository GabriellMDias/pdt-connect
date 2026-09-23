"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.displayWeatherLocationKey = displayWeatherLocationKey;
function displayWeatherLocationKey(location) {
    return `${location.state.trim().toUpperCase()}:${location.cityCode}`;
}
//# sourceMappingURL=display-weather.types.js.map