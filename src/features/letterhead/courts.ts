export const supremeCourt = 'Supreme Court of India';

const highCourts = [
  ['Allahabad', 'Prayagraj'], ['Andhra Pradesh', 'Amaravati'], ['Bombay', 'Mumbai'],
  ['Calcutta', 'Kolkata'], ['Chhattisgarh', 'Bilaspur'], ['Delhi', 'New Delhi'],
  ['Gauhati', 'Guwahati'], ['Gujarat', 'Ahmedabad'], ['Himachal Pradesh', 'Shimla'],
  ['Jammu & Kashmir and Ladakh', ''], ['Jharkhand', 'Ranchi'], ['Karnataka', 'Bengaluru'],
  ['Kerala', 'Ernakulam'], ['Madhya Pradesh', 'Jabalpur'], ['Madras', 'Chennai'],
  ['Manipur', 'Imphal'], ['Meghalaya', 'Shillong'], ['Orissa', 'Cuttack'], ['Patna', 'Patna'],
  ['Punjab and Haryana', 'Chandigarh'], ['Rajasthan', 'Jodhpur'], ['Sikkim', 'Gangtok'],
  ['Telangana', 'Hyderabad'], ['Tripura', 'Agartala'], ['Uttarakhand', 'Nainital'],
] as const;

export const courtPresets = [
  { value: supremeCourt, label: supremeCourt, title: 'IN THE SUPREME COURT OF INDIA' },
  ...highCourts.map(([name, city]) => ({
    value: `High Court of ${name}`, label: `High Court of ${name}`,
    title: `IN THE HIGH COURT OF ${name.toUpperCase()}${city ? ` AT ${city.toUpperCase()}` : ''}`,
  })),
];

export function courtTitle(court: string) {
  return courtPresets.find((preset) => preset.value === court)?.title ??
    (court ? `IN THE ${court.toUpperCase()}` : '');
}

