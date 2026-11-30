/**
 * Districts (the address form's "City / district" list) and the first three digits each state's pincodes start with. Built 2026-11-30 by donation_sarvamangal/scripts/build-india-places.mjs from Wikipedia's "List of districts in India" (with official renames) and GeoNames' postal codes for India. The same data is in donation_sarvamangal/src/lib/india-places.ts and sarvam_donation_management/constants/india_places.json - rebuild both together, don't edit by hand.
 */
export interface StatePlaces {
  districts: readonly string[];
  pincodePrefixes: readonly string[];
}

export const INDIA_PLACES: Readonly<Record<string, StatePlaces>> = {
  "Andhra Pradesh": {
    districts: ["Alluri Sitharama Raju","Anakapalli","Ananthapuramu","Annamayya","Bapatla","Chittoor","Dr. B.R. Ambedkar Konaseema","East Godavari","Eluru","Guntur","Kakinada","Krishna","Kurnool","Markapuram","Nandyal","Nellore","NTR","Palnadu","Parvathipuram Manyam","Polavaram","Prakasam","Sri Sathya Sai","Srikakulam","Tirupati","Visakhapatnam","Vizianagaram","West Godavari","YSR Kadapa"],
    pincodePrefixes: ["505","515","516","517","518","520","521","522","523","524","530","531","532","533","534","535"],
  },
  "Arunachal Pradesh": {
    districts: ["Anjaw","Bichom","Changlang","East Kameng","East Siang","Kamle","Keyi Panyor","Kra Daadi","Kurung Kumey","Lepa Rada","Lohit","Longding","Lower Dibang Valley","Lower Siang","Lower Subansiri","Namsai","Pakke-Kessang","Papum Pare","Shi Yomi","Siang","Tawang","Tirap","Upper Dibang Valley","Upper Siang","Upper Subansiri","West Kameng","West Siang"],
    pincodePrefixes: ["790","791","792"],
  },
  "Assam": {
    districts: ["Bajali","Baksa","Barpeta","Biswanath","Bongaigaon","Cachar","Charaideo","Chirang","Darrang","Dhemaji","Dhubri","Dibrugarh","Dima Hasao","Goalpara","Golaghat","Hailakandi","Hojai","Jorhat","Kamrup","Kamrup Metropolitan","Karbi Anglong","Karimganj","Kokrajhar","Lakhimpur","Majuli","Morigaon","Nagaon","Nalbari","Sivasagar","Sonitpur","South Salmara-Mankachar","Tamulpur","Tinsukia","Udalguri","West Karbi Anglong"],
    pincodePrefixes: ["781","782","783","784","785","786","787","788"],
  },
  "Bihar": {
    districts: ["Araria","Arwal","Aurangabad","Banka","Begusarai","Bhagalpur","Bhojpur","Buxar","Darbhanga","East Champaran","Gaya","Gopalganj","Jamui","Jehanabad","Kaimur","Katihar","Khagaria","Kishanganj","Lakhisarai","Madhepura","Madhubani","Munger","Muzaffarpur","Nalanda","Nawada","Patna","Purnia","Rohtas","Saharsa","Samastipur","Saran","Sheikhpura","Sheohar","Sitamarhi","Siwan","Supaul","Vaishali","West Champaran"],
    pincodePrefixes: ["800","801","802","803","804","805","811","812","813","814","821","823","824","841","842","843","844","845","846","847","848","851","852","853","854","855"],
  },
  "Chhattisgarh": {
    districts: ["Balod","Baloda Bazar","Balrampur-Ramanujganj","Bastar","Bemetara","Bijapur","Bilaspur","Dantewada","Dhamtari","Durg","Gariaband","Gaurela-Pendra-Marwahi","Janjgir-Champa","Jashpur","Kabirdham","Kanker","Khairagarh-Chhuikhadan-Gandai","Kondagaon","Korba","Korea","Mahasamund","Manendragarh-Chirmiri-Bharatpur","Mohla-Manpur-Ambagarh Chowki","Mungeli","Narayanpur","Raigarh","Raipur","Rajnandgaon","Sakti","Sarangarh-Bilaigarh","Sukma","Surajpur","Surguja"],
    pincodePrefixes: ["490","491","492","493","494","495","496","497"],
  },
  "Goa": {
    districts: ["Kushavati","North Goa","South Goa"],
    pincodePrefixes: ["403"],
  },
  "Gujarat": {
    districts: ["Ahmedabad","Amreli","Anand","Aravalli","Banaskantha","Bharuch","Bhavnagar","Botad","Chhota Udaipur","Dahod","Dang","Devbhumi Dwarka","Gandhinagar","Gir Somnath","Jamnagar","Junagadh","Kheda","Kutch","Mahisagar","Mehsana","Morbi","Narmada","Navsari","Panchmahal","Patan","Porbandar","Rajkot","Sabarkantha","Surat","Surendranagar","Tapi","Vadodara","Valsad","Vav-Tharad"],
    pincodePrefixes: ["360","361","362","363","364","365","370","380","382","383","384","385","387","388","389","390","391","392","393","394","395","396"],
  },
  "Haryana": {
    districts: ["Ambala","Bhiwani","Charkhi Dadri","Faridabad","Fatehabad","Gurugram","Hansi","Hisar","Jhajjar","Jind","Kaithal","Karnal","Kurukshetra","Mahendragarh","Nuh","Palwal","Panchkula","Panipat","Rewari","Rohtak","Sirsa","Sonipat","Yamunanagar"],
    pincodePrefixes: ["121","122","123","124","125","126","127","131","132","133","134","135","136"],
  },
  "Himachal Pradesh": {
    districts: ["Bilaspur","Chamba","Hamirpur","Kangra","Kinnaur","Kullu","Lahaul and Spiti","Mandi","Shimla","Sirmaur","Solan","Una"],
    pincodePrefixes: ["171","172","173","174","175","176","177"],
  },
  "Jharkhand": {
    districts: ["Bokaro","Chatra","Deoghar","Dhanbad","Dumka","East Singhbhum","Garhwa","Giridih","Godda","Gumla","Hazaribag","Jamtara","Khunti","Koderma","Latehar","Lohardaga","Pakur","Palamu","Ramgarh","Ranchi","Sahibganj","Seraikela-Kharsawan","Simdega","West Singhbhum"],
    pincodePrefixes: ["813","814","815","816","822","825","826","827","828","829","831","832","833","834","835"],
  },
  "Karnataka": {
    districts: ["Bagalkot","Ballari","Belagavi","Bengaluru Rural","Bengaluru South (Ramanagara)","Bengaluru Urban","Bidar","Chamarajanagar","Chikkaballapur","Chikkamagaluru","Chitradurga","Dakshina Kannada","Davanagere","Dharwad","Gadag","Hassan","Haveri","Kalaburagi","Kodagu","Kolar","Koppal","Mandya","Mysuru","Raichur","Shivamogga","Tumakuru","Udupi","Uttara Kannada","Vijayanagara","Vijayapura (Bijapur)","Yadgir"],
    pincodePrefixes: ["560","561","562","563","570","571","572","573","574","575","576","577","580","581","582","583","584","585","586","587","590","591"],
  },
  "Kerala": {
    districts: ["Alappuzha","Ernakulam","Idukki","Kannur","Kasaragod","Kollam","Kottayam","Kozhikode","Malappuram","Palakkad","Pathanamthitta","Thiruvananthapuram","Thrissur","Wayanad"],
    pincodePrefixes: ["670","671","673","676","678","679","680","682","683","685","686","688","689","690","691","695"],
  },
  "Maharashtra": {
    districts: ["Ahilyanagar (Ahmednagar)","Akola","Amravati","Beed","Bhandara","Buldhana","Chandrapur","Chhatrapati Sambhajinagar (Aurangabad)","Dharashiv (Osmanabad)","Dhule","Gadchiroli","Gondia","Hingoli","Jalgaon","Jalna","Kolhapur","Latur","Mumbai City","Mumbai Suburban","Nagpur","Nanded","Nandurbar","Nashik","Palghar","Parbhani","Pune","Raigad","Ratnagiri","Sangli","Satara","Sindhudurg","Solapur","Thane","Wardha","Washim","Yavatmal"],
    pincodePrefixes: ["400","401","402","410","411","412","413","414","415","416","421","422","423","424","425","431","440","441","442","443","444","445"],
  },
  "Madhya Pradesh": {
    districts: ["Agar Malwa","Alirajpur","Anuppur","Ashoknagar","Balaghat","Barwani","Betul","Bhind","Bhopal","Burhanpur","Chhatarpur","Chhindwara","Damoh","Datia","Dewas","Dhar","Dindori","Guna","Gwalior","Harda","Indore","Jabalpur","Jhabua","Katni","Khandwa","Khargone","Maihar","Mandla","Mandsaur","Mauganj","Morena","Narmadapuram (Hoshangabad)","Narsinghpur","Neemuch","Niwari","Pandhurna","Panna","Raisen","Rajgarh","Ratlam","Rewa","Sagar","Satna","Sehore","Seoni","Shahdol","Shajapur","Sheopur","Shivpuri","Sidhi","Singrauli","Tikamgarh","Ujjain","Umaria","Vidisha"],
    pincodePrefixes: ["450","451","452","453","454","455","456","457","458","460","461","462","463","464","465","466","470","471","472","473","474","475","476","477","480","481","482","483","484","485","486","487","488"],
  },
  "Manipur": {
    districts: ["Bishnupur","Chandel","Churachandpur","Imphal East","Imphal West","Jiribam","Kakching","Kamjong","Kangpokpi","Noney","Pherzawl","Senapati","Tamenglong","Tengnoupal","Thoubal","Ukhrul"],
    pincodePrefixes: ["795"],
  },
  "Meghalaya": {
    districts: ["East Garo Hills","East Jaintia Hills","East Khasi Hills","Eastern West Khasi Hills","North Garo Hills","Ri Bhoi","South Garo Hills","South West Garo Hills","South West Khasi Hills","West Garo Hills","West Jaintia Hills","West Khasi Hills"],
    pincodePrefixes: ["783","793","794"],
  },
  "Mizoram": {
    districts: ["Aizawl","Champhai","Hnahthial","Khawzawl","Kolasib","Lawngtlai","Lunglei","Mamit","Saitual","Serchhip","Siaha"],
    pincodePrefixes: ["796"],
  },
  "Nagaland": {
    districts: ["Chümoukedima","Dimapur","Kiphire","Kohima","Longleng","Mokokchung","Mon","Niuland","Noklak","Peren","Phek","Shamator","Tseminyü","Tuensang","Wokha","Zunheboto"],
    pincodePrefixes: ["797","798"],
  },
  "Odisha": {
    districts: ["Angul","Balangir","Balasore","Bargarh","Bhadrak","Boudh","Cuttack","Debagarh","Dhenkanal","Gajapati","Ganjam","Jagatsinghpur","Jajpur","Jharsuguda","Kalahandi","Kandhamal","Kendrapara","Kendujhar","Khordha","Koraput","Malkangiri","Mayurbhanj","Nabarangpur","Nayagarh","Nuapada","Puri","Rayagada","Sambalpur","Subarnapur","Sundargarh"],
    pincodePrefixes: ["751","752","753","754","755","756","757","758","759","760","761","762","763","764","765","766","767","768","769","770"],
  },
  "Punjab": {
    districts: ["Amritsar","Barnala","Bathinda","Faridkot","Fatehgarh Sahib","Fazilka","Firozpur","Gurdaspur","Hoshiarpur","Jalandhar","Kapurthala","Ludhiana","Malerkotla","Mansa","Moga","Pathankot","Patiala","Rupnagar","Sahibzada Ajit Singh Nagar (Mohali)","Sangrur","Shahid Bhagat Singh Nagar (Nawanshahr)","Sri Muktsar Sahib","Tarn Taran"],
    pincodePrefixes: ["140","141","142","143","144","145","146","147","148","151","152","160"],
  },
  "Rajasthan": {
    districts: ["Ajmer","Alwar","Balotra","Banswara","Baran","Barmer","Beawar","Bharatpur","Bhilwara","Bikaner","Bundi","Chittorgarh","Churu","Dausa","Deeg","Dholpur","Didwana Kuchaman","Dungarpur","Hanumangarh","Jaipur","Jaisalmer","Jalore","Jhalawar","Jhunjhunu","Jodhpur","Karauli","Khairthal-Tijara","Kota","Kotputli-Behror","Nagaur","Pali","Phalodi","Pratapgarh","Rajsamand","Salumbar","Sawai Madhopur","Sikar","Sirohi","Sri Ganganagar","Tonk","Udaipur"],
    pincodePrefixes: ["301","302","303","304","305","306","307","311","312","313","314","321","322","323","324","325","326","327","328","331","332","333","334","335","341","342","343","344","345"],
  },
  "Sikkim": {
    districts: ["Gangtok","Gyalshing","Mangan","Namchi","Pakyong","Soreng"],
    pincodePrefixes: ["737"],
  },
  "Tamil Nadu": {
    districts: ["Ariyalur","Chengalpattu","Chennai","Coimbatore","Cuddalore","Dharmapuri","Dindigul","Erode","Kallakurichi","Kanchipuram","Kanyakumari","Karur","Krishnagiri","Madurai","Mayiladuthurai","Nagapattinam","Namakkal","Nilgiris","Perambalur","Pudukkottai","Ramanathapuram","Ranipet","Salem","Sivaganga","Tenkasi","Thanjavur","Theni","Thoothukudi","Tiruchirappalli","Tirunelveli","Tirupattur","Tiruppur","Tiruvallur","Tiruvannamalai","Tiruvarur","Vellore","Viluppuram","Virudhunagar"],
    pincodePrefixes: ["600","601","602","603","604","605","606","607","608","609","610","611","612","613","614","620","621","622","623","624","625","626","627","628","629","630","631","632","635","636","637","638","639","641","642","643"],
  },
  "Tripura": {
    districts: ["Dhalai","Gomati","Khowai","North Tripura","Sepahijala","South Tripura","Unakoti","West Tripura"],
    pincodePrefixes: ["799"],
  },
  "Telangana": {
    districts: ["Adilabad","Bhadradri Kothagudem","Hanamkonda","Hyderabad","Jagtial","Jangaon","Jayashankar Bhupalpally","Jogulamba Gadwal","Kamareddy","Karimnagar","Khammam","Kumuram Bheem Asifabad","Mahabubabad","Mahbubnagar","Mancherial","Medak","Medchal-Malkajgiri","Mulugu","Nagarkurnool","Nalgonda","Narayanpet","Nirmal","Nizamabad","Peddapalli","Rajanna Sircilla","Ranga Reddy","Sangareddy","Siddipet","Suryapet","Vikarabad","Wanaparthy","Warangal","Yadadri Bhuvanagiri"],
    pincodePrefixes: ["500","501","502","503","504","505","506","507","508","509","533"],
  },
  "Uttar Pradesh": {
    districts: ["Agra","Aligarh","Ambedkar Nagar","Amethi","Amroha","Auraiya","Ayodhya","Azamgarh","Bagpat","Bahraich","Ballia","Balrampur","Banda","Barabanki","Bareilly","Basti","Bhadohi","Bijnor","Budaun","Bulandshahr","Chandauli","Chitrakoot","Deoria","Etah","Etawah","Farrukhabad","Fatehpur","Firozabad","Gautam Buddha Nagar","Ghaziabad","Ghazipur","Gonda","Gorakhpur","Hamirpur","Hapur","Hardoi","Hathras","Jalaun","Jaunpur","Jhansi","Kannauj","Kanpur Dehat","Kanpur Nagar","Kasganj","Kaushambi","Kushinagar","Lakhimpur Kheri","Lalitpur","Lucknow","Maharajganj","Mahoba","Mainpuri","Mathura","Mau","Meerut","Mirzapur","Moradabad","Muzaffarnagar","Pilibhit","Pratapgarh","Prayagraj","Raebareli","Rampur","Saharanpur","Sambhal","Sant Kabir Nagar","Shahjahanpur","Shamli","Shravasti","Siddharthnagar","Sitapur","Sonbhadra","Sultanpur","Unnao","Varanasi"],
    pincodePrefixes: ["201","202","203","204","205","206","207","208","209","210","211","212","221","222","223","224","225","226","227","228","229","230","231","232","233","241","242","243","244","245","246","247","250","251","261","262","271","272","273","274","275","276","277","281","282","283","284","285"],
  },
  "Uttarakhand": {
    districts: ["Almora","Bageshwar","Chamoli","Champawat","Dehradun","Haridwar","Nainital","Pauri Garhwal","Pithoragarh","Rudraprayag","Tehri Garhwal","Udham Singh Nagar","Uttarkashi"],
    pincodePrefixes: ["244","246","247","248","249","262","263"],
  },
  "West Bengal": {
    districts: ["Alipurduar","Bankura","Birbhum","Cooch Behar","Dakshin Dinajpur","Darjeeling","Hooghly","Howrah","Jalpaiguri","Jhargram","Kalimpong","Kolkata","Maldah","Murshidabad","Nadia","North 24 Parganas","Paschim Bardhaman","Paschim Medinipur","Purba Bardhaman","Purba Medinipur","Purulia","South 24 Parganas","Uttar Dinajpur"],
    pincodePrefixes: ["700","711","712","713","721","722","723","731","732","733","734","735","736","741","742","743"],
  },
  "Andaman & Nicobar (UT)": {
    districts: ["Nicobar","North and Middle Andaman","South Andaman"],
    pincodePrefixes: ["744"],
  },
  "Chandigarh (UT)": {
    districts: ["Chandigarh"],
    pincodePrefixes: ["140","160"],
  },
  "Dadra & Nagar Haveli and Daman & Diu (UT)": {
    districts: ["Dadra and Nagar Haveli","Daman","Diu"],
    pincodePrefixes: ["362","396"],
  },
  "Delhi [National Capital Territory (NCT)]": {
    districts: ["Central Delhi","East Delhi","New Delhi","North Delhi","North East Delhi","North West Delhi","Shahdara","South Delhi","South East Delhi","South West Delhi","West Delhi"],
    pincodePrefixes: ["110"],
  },
  "Jammu & Kashmir (UT)": {
    districts: ["Anantnag","Bandipore","Baramulla","Budgam","Doda","Ganderbal","Jammu","Kathua","Kishtwar","Kulgam","Kupwara","Poonch","Pulwama","Rajouri","Ramban","Reasi","Samba","Shopian","Srinagar","Udhampur"],
    pincodePrefixes: ["180","181","182","184","185","190","191","192","193","194"],
  },
  "Ladakh (UT)": {
    districts: ["Changthang","Drass","Kargil","Leh","Nubra","Sankoo","Sham","Zanskar"],
    pincodePrefixes: ["194"],
  },
  "Lakshadweep (UT)": {
    districts: ["Lakshadweep"],
    pincodePrefixes: ["682"],
  },
  "Puducherry (UT)": {
    districts: ["Karaikal","Mahé","Puducherry","Yanam"],
    pincodePrefixes: ["533","605","607","609","673"],
  },
};
