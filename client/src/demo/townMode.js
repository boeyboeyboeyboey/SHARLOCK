import { isPhone } from '../features/hub/deviceCheck.js'
import { TOWN_MODE_KEY } from '../features/legacy-town/useTownMode.js'

// the demo opens phones in the 3d wharf; a saved 2d or 3d choice still wins, and a phone
// without webgl2 still falls back to 2d inside useTownMode
export function preferHubOnPhones() {
  try {
    if (isPhone() && !localStorage.getItem(TOWN_MODE_KEY)) {
      localStorage.setItem(TOWN_MODE_KEY, '3d')
    }
  } catch {
    // storage can be blocked; the normal phone default then applies
  }
}
