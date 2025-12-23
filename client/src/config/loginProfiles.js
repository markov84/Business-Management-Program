const loginProfiles = {
  admin: {
    username: process.env.REACT_APP_ADMIN_LOGIN || 'Admin Markov',
    password: process.env.REACT_APP_ADMIN_PASSWORD || 'Markov8406162224+',
    label: 'Администратор'
  },
  observer: {
    username: process.env.REACT_APP_OBSERVER_LOGIN || 'guest',
    password: process.env.REACT_APP_OBSERVER_PASSWORD || 'guest123',
    label: 'Наблюдател'
  }
};

export default loginProfiles;
