export type TripTone = 'blue' | 'green' | 'red' | 'yellow';
export type Coordinates = [latitude: number, longitude: number];

export interface Trip {
  id: string;
  plate: string;
  driver: string;
  requester: string;
  sector: string;
  category: string;
  from: string;
  to: string;
  status: string;
  tone: TripTone;
  distance: string;
  updated: string;
  path: Coordinates[];
}
