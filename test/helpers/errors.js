const internalError = { message: "Erro interno. Tente novamente." };

// Keeps expected errors out of the test output. Call after jest.resetAllMocks().
const silenceLog = () => jest.spyOn(console, "error").mockImplementation(() => {});

const expectLogged = (message) =>
  expect(console.error).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ message }));

module.exports = { internalError, silenceLog, expectLogged };
