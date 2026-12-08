export interface DistrictInfo {
  name: string;
  slug: string;
  zone: 'Lower Assam' | 'Upper Assam' | 'Central Assam' | 'Barak Valley' | 'BTR' | 'Hill Districts';
  headquarters: string;
}

export const ASSAM_DISTRICTS: DistrictInfo[] = [
  { name: 'Bajali', slug: 'bajali', zone: 'Lower Assam', headquarters: 'Pathsala' },
  { name: 'Baksa', slug: 'baksa', zone: 'BTR', headquarters: 'Mushalpur' },
  { name: 'Barpeta', slug: 'barpeta', zone: 'Lower Assam', headquarters: 'Barpeta' },
  { name: 'Biswanath', slug: 'biswanath', zone: 'Upper Assam', headquarters: 'Biswanath Chariali' },
  { name: 'Bongaigaon', slug: 'bongaigaon', zone: 'Lower Assam', headquarters: 'Bongaigaon' },
  { name: 'Cachar', slug: 'cachar', zone: 'Barak Valley', headquarters: 'Silchar' },
  { name: 'Charaideo', slug: 'charaideo', zone: 'Upper Assam', headquarters: 'Sonari' },
  { name: 'Chirang', slug: 'chirang', zone: 'BTR', headquarters: 'Kajalgaon' },
  { name: 'Darrang', slug: 'darrang', zone: 'Central Assam', headquarters: 'Mangaldoi' },
  { name: 'Dhemaji', slug: 'dhemaji', zone: 'Upper Assam', headquarters: 'Dhemaji' },
  { name: 'Dhubri', slug: 'dhubri', zone: 'Lower Assam', headquarters: 'Dhubri' },
  { name: 'Dibrugarh', slug: 'dibrugarh', zone: 'Upper Assam', headquarters: 'Dibrugarh' },
  { name: 'Dima Hasao', slug: 'dima-hasao', zone: 'Hill Districts', headquarters: 'Haflong' },
  { name: 'Goalpara', slug: 'goalpara', zone: 'Lower Assam', headquarters: 'Goalpara' },
  { name: 'Golaghat', slug: 'golaghat', zone: 'Upper Assam', headquarters: 'Golaghat' },
  { name: 'Hailakandi', slug: 'hailakandi', zone: 'Barak Valley', headquarters: 'Hailakandi' },
  { name: 'Hojai', slug: 'hojai', zone: 'Central Assam', headquarters: 'Hojai' },
  { name: 'Jorhat', slug: 'jorhat', zone: 'Upper Assam', headquarters: 'Jorhat' },
  { name: 'Kamrup', slug: 'kamrup', zone: 'Lower Assam', headquarters: 'Amingaon' },
  { name: 'Kamrup Metropolitan', slug: 'kamrup-metropolitan', zone: 'Lower Assam', headquarters: 'Guwahati' },
  { name: 'Karbi Anglong', slug: 'karbi-anglong', zone: 'Hill Districts', headquarters: 'Diphu' },
  { name: 'Kokrajhar', slug: 'kokrajhar', zone: 'BTR', headquarters: 'Kokrajhar' },
  { name: 'Lakhimpur', slug: 'lakhimpur', zone: 'Upper Assam', headquarters: 'North Lakhimpur' },
  { name: 'Majuli', slug: 'majuli', zone: 'Upper Assam', headquarters: 'Garamur' },
  { name: 'Morigaon', slug: 'morigaon', zone: 'Central Assam', headquarters: 'Morigaon' },
  { name: 'Nagaon', slug: 'nagaon', zone: 'Central Assam', headquarters: 'Nagaon' },
  { name: 'Nalbari', slug: 'nalbari', zone: 'Lower Assam', headquarters: 'Nalbari' },
  { name: 'Sivasagar', slug: 'sivasagar', zone: 'Upper Assam', headquarters: 'Sivasagar' },
  { name: 'Sonitpur', slug: 'sonitpur', zone: 'Central Assam', headquarters: 'Tezpur' },
  { name: 'South Salmara-Mankachar', slug: 'south-salmara-mankachar', zone: 'Lower Assam', headquarters: 'Hatsingimari' },
  { name: 'Sribhumi', slug: 'sribhumi', zone: 'Barak Valley', headquarters: 'Sribhumi' },
  { name: 'Tamulpur', slug: 'tamulpur', zone: 'BTR', headquarters: 'Tamulpur' },
  { name: 'Tinsukia', slug: 'tinsukia', zone: 'Upper Assam', headquarters: 'Tinsukia' },
  { name: 'Udalguri', slug: 'udalguri', zone: 'BTR', headquarters: 'Udalguri' },
  { name: 'West Karbi Anglong', slug: 'west-karbi-anglong', zone: 'Hill Districts', headquarters: 'Hamren' },
];
