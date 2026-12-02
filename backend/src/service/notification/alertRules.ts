import driverModel from "../../models/driverModel";
import vehicleModel from "../../models/vehicleModel";

import fleetSettingsModel from "../../models/fleetSettingsModel";
const LICENSE_WARN_DAYS = 30;

export const getLicenseAlerts = async () => {
  const drivers = await driverModel.getDriverWLicenseExp(LICENSE_WARN_DAYS);
  return drivers.map((d) => ({
    ...d,
    severity:
      d.dias_restantes < 0
        ? "critica"
        : d.dias_restantes <= 7
          ? "alta"
          : "aviso",
  }));
};

export const getMaintanceAlerts = async () => {
  const { intervalKm: interval, warningKm: warning } = (
    await fleetSettingsModel.get()
  ).maintenance;
  const vehicles = await vehicleModel.getNearMaintance(interval, warning);
  return vehicles.map((v) => ({
    ...v,
    severity: v.km_restantes <= 0 ? "critica" : "aviso",
  }));
};
