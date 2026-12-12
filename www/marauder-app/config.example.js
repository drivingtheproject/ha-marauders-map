/* Marauder's Map app: start-up settings.
 * Almost everything (people, tasks, rewards, pages, floors, rooms) is set up in the app's
 * admin pages (the key at the bottom right) and saved inside Home Assistant.
 * This file is only read the first time, before anything has been saved there.
 *
 * The installer makes config.js from this file once and never overwrites it.
 * Do NOT put an access token here: everything in config/www can be read by anyone on
 * your network. The app asks you to sign in and keeps the login in the browser.
 */
window.MARAUDER_CONFIG = {
  // Only used when the app is NOT opened from Home Assistant itself (/local/...).
  hass: { url: 'http://192.168.68.122:8123' },

  house: { name: 'The Marauder’s Map' }
};
