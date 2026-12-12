/* Marauder's Map app settings.
 * Copy this file to config.js and edit it. The installer makes config.js once and never
 * overwrites it. Do NOT put your access token here: everything in config/www can be read
 * by anyone on your network. The app asks for it on first start and keeps it in the browser.
 *
 * A page is a CSS grid: `columns` and `areas` work like grid-template-columns / -areas.
 * Each module sits in an area; several modules in one area stack top to bottom.
 * Add `grow: true` to let a module take the spare height.
 */
window.MARAUDER_CONFIG = {
  hass: { url: 'http://192.168.68.122:8123' },  // only used when the app is NOT opened from HA itself
  // locale: 'en-GB', hour12: false,
  idleReturnSeconds: 120,                        // back to the first page after 2 minutes untouched

  family: {
    // Leave members out to use every person.* in HA. Defaults per person, from the name:
    //   points: input_number.<name>_points   chores: todo.<name>_chores
    // members: [
    //   { person: 'person.saurabh', color: '#7a1f1f' },
    //   { name: 'Kid', person: 'person.kid', points: 'input_number.kid_points', chores: 'todo.kid_chores' }
    // ]
  },

  pages: [
    { title: 'The Map', icon: '🗺', columns: '3fr 1fr', areas: ['map side'],
      modules: [
        { type: 'marauders-map', area: 'map',
          thresholds: { hot: 25, cold: 18, humid: 65 },
          // Entity IDs per room. Only list what you change; the rest keep the defaults
          // from modules/marauders-map.js. Lights can be switch.* or light.*.
          rooms: {
            master_bedroom: { lights: ['switch.replace_me_master_bedroom_light'], motion: 'binary_sensor.replace_me_master_bedroom_motion' },
            guest_bedroom:  { motion: 'binary_sensor.replace_me_guest_bedroom_motion' },
            kid_bedroom:    { motion: 'binary_sensor.replace_me_kid_bedroom_motion' },
            guest_bathroom: { lights: ['switch.replace_me_guest_bathroom_light'] },
            puja_room:      { lights: ['switch.replace_me_puja_room_spotlight'] },
            stairs:         { lights: ['switch.replace_me_stairs_light'] },
            hallway:        { lights: ['switch.replace_me_hallway_light'],
                              temperature: 'sensor.replace_me_hallway_temperature', humidity: 'sensor.replace_me_hallway_humidity' }
          } },
        { type: 'clock', area: 'side' },
        { type: 'family', area: 'side', compact: true },
        { type: 'calendar', area: 'side', days: 4, max: 6, grow: true }   // entities: ['calendar.family']
      ] },

    { title: 'Family', icon: '⭐', columns: '2fr 1fr', rows: 'auto 1fr', areas: ['fam rewards', 'chores rewards'],
      modules: [
        { type: 'family', area: 'fam' },
        { type: 'chores', area: 'chores', grow: true, defaultPoints: 1, resetDaily: true },
        { type: 'rewards', area: 'rewards', grow: true,
          rewards: [
            { name: '30 minutes of screen time', cost: 10, icon: '🎮' },
            { name: 'Pick the dessert', cost: 15, icon: '🍨' },
            { name: 'Stay up 30 minutes later', cost: 25, icon: '🌙' },
            { name: 'Choose the family film', cost: 30, icon: '🎬' },
            { name: 'A new book', cost: 60, icon: '📚' },
            { name: 'Day out of your choice', cost: 150, icon: '🎡' }
          ] }
      ] },

    { title: 'Lists', icon: '📜', columns: '1fr 1fr 1fr', areas: ['tasks shop cal'],
      modules: [
        { type: 'todo', area: 'tasks', title: 'To-do', icon: '✒', entity: 'todo.tasks', grow: true },
        { type: 'todo', area: 'shop', title: 'Shopping', icon: '🛒', entity: 'todo.shopping_list', grow: true },
        { type: 'calendar', area: 'cal', days: 14, max: 20, grow: true }
      ] }
  ]
};
