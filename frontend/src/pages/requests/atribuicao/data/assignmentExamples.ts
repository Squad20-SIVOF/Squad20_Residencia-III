import type { Driver } from '@/pages/drivers/types'
import type { Vehicle } from '@/pages/vehicles/types'

const vehicles = [
  {
    id: 'exemplo-fiorino',
    model: 'Fiat Fiorino',
    plate: 'ABC1D23',
  },
  {
    id: 'exemplo-kangoo',
    model: 'Renault Kangoo',
    plate: 'DEF4G56',
  },
  {
    id: 'exemplo-strada',
    model: 'Fiat Strada',
    plate: 'GHI7J89',
  },
]

const assignmentExampleVehicles: Vehicle[] = vehicles.map(({ id, model, plate }) => ({
  id,
  identification: id,
  model,
  plate,
  fuelType: 'Flex',
  maxCapacity: 2,
  status: 'ativo',
  mileageKm: 0,
  fleet: 'Administrativa',
  nextInspection: '',
}))

const drivers = [
  {
    id: 'exemplo-ana',
    name: 'Ana Martins',
    cnh: '00123456789',
    cnhCategory: 'D',
    cnhExpiry: '2028-06-18',
  },
  {
    id: 'exemplo-carlos',
    name: 'Carlos Santos',
    cnh: '00567891234',
    cnhCategory: 'B',
    cnhExpiry: '2028-09-22',
  },
  {
    id: 'exemplo-renata',
    name: 'Renata Costa',
    cnh: '00891234567',
    cnhCategory: 'D',
    cnhExpiry: '2029-03-15',
  },
] satisfies Pick<Driver, 'id' | 'name' | 'cnh' | 'cnhCategory' | 'cnhExpiry'>[]

const assignmentExampleDrivers: Driver[] = drivers.map((driver) => ({
  ...driver,
  cpf: '',
  phone: '',
  email: '',
  fleet: 'Administrativa',
  vehicles: [],
  isWildcard: false,
  status: 'ativo',
  createdAt: '',
}))

export const svoAssignmentExampleVehicles: Vehicle[] = assignmentExampleVehicles.map(
  (vehicle) => ({ ...vehicle, fleet: 'SVO' }),
)

export const svoAssignmentExampleDrivers: Driver[] = assignmentExampleDrivers.map(
  (driver) =>
    driver.id === 'exemplo-carlos'
      ? { ...driver, fleet: '', isWildcard: true }
      : { ...driver, fleet: 'SVO' },
)
