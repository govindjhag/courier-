/// Single side-effecting entry point: importing this module registers every
/// courier adapter. app.ts / worker.main.ts import this once at boot.
///
/// TO ADD A NEW COURIER: create src/couriers/<partner>/, implement
/// ICourierAdapter (see types.ts), call registerCourier("<partner>", ...)
/// at module load time (see mockcourier/mock.adapter.ts for the minimal
/// example), then add one import line below. Nothing else in the codebase
/// changes — no controller, DTO, service, or other adapter is touched.

import "./mockcourier/mock.adapter";
import "./urbanebolt/urbanebolt.adapter";

export { resolveCourier, listSupportedCouriers, registerCourier } from "./courier.registry";
