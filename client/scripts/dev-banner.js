const os = require('os');

const PORT = process.env.PORT || 5041;
const HOST = process.env.HOST || '0.0.0.0';

const getLanAddresses = () => {
  const interfaces = os.networkInterfaces();
  const addresses = [];

  Object.values(interfaces).forEach((netList) => {
    netList?.forEach((net) => {
      if (net.family === 'IPv4' && !net.internal) {
        addresses.push(net.address);
      }
    });
  });

  return addresses.length ? addresses : ['<your-PC-IPv4>'];
};

const divider = '\n===========================================';

console.log(divider);
console.log(' Business Management System Dev Server');
console.log(' Host  :', HOST);
console.log(' Port  :', PORT);
console.log(' Local : http://localhost:' + PORT);

const lanAddresses = getLanAddresses();
lanAddresses.forEach((ip) => {
  console.log(' LAN   : http://' + ip + ':' + PORT);
});

console.log('\n📱 От телефон/таблет: увери се, че си в същия Wi-Fi и отвори LAN адреса.');
console.log('🛡️ Ако няма връзка, провери Windows Firewall и настройките на рутера.');
console.log('🔁 Backend остава на http://localhost:5000 (CRA прокси ще го достъпи автоматично).');
console.log(divider + '\n');
