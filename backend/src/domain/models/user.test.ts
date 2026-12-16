import User from './User.js';
import { PhotoMetadataNotFoundError } from '../errors/PhotoMetadataNotFoundError.js';
import { describe, test, expect, beforeAll, afterAll, afterEach, beforeEach } from 'vitest';
import {EmailVerificationRepository} from '../../infra/db/repository/EmailVerificationRepository.js';
import {UserRepository} from '../../infra/db/repository/UserRepository.js';
import {PasswordResetRepository} from '../../infra/db/repository/PasswordResetRepository.js';
import {PhotoMetadataRepository} from '../../infra/db/repository/PhotoMetadataRepository.js';
import type { PasswordReset } from './entity/PasswordReset.js';
import type { EmailVerification } from '../models/entity/EmailVerification.js';
import {  Role, type User as UserEntity } from './entity/User.js';
import { Trait } from './entity/PhotoMetadata.js';
import { InvalidEmailError } from '../errors/InvalidEmailError.js';
import { EmailVerificationNotFoundError } from '../errors/EmailVerificationNotFound.js';
import { InvalidEmailVerificationError } from '../errors/InvalidEmailVerification.js';
import { InvalidUsernameError } from '../errors/InvalidUsernameError.js';
import { UserExistsError } from '../errors/UserExistsError.js';
import { UserNotFoundError } from '../errors/UserNotFoundError.js';
import { InvalidPasswordError } from '../errors/InvalidPasswordError.js';
import { InvalidPasswordResetCodeError } from '../errors/InvalidPasswordResetCode.js';
import { InvalidOffsetOrLimitError } from '../errors/InvalidOffsetOrLimitError.js';
import { InvalidQueryError } from '../errors/InvalidQueryError.js';
import { InvalidCredentialsError } from '../errors/InvalidCredentialsError.js';
import { TokenService } from '../services/TokenService.js';
import { randomUUID } from 'node:crypto';
import { InvalidUserIdError } from '../errors/InvalidUserIdError.js';
import { ForbiddenError } from '../errors/ForbiddenError.js';
import { SessionRepository } from '../../infra/db/repository/SessionRepository.js';
import { Session } from '../models/Session.js';

describe('User Model Tests', () => {
  const email = 'test@example.com';
  const username = 'testuser123';
  const password = 'Password!123';
  
  const cleanUpTestDB = async () => {
    await SessionRepository.deleteAll();
    await EmailVerificationRepository.deleteAll();
    await PasswordResetRepository.deleteAll();
    await PhotoMetadataRepository.deleteAll();
    await UserRepository.deleteAll();
  };
  const checkUser = (user: UserEntity, expectedUsername: string, expectedEmail: string) => {
    expect(user).toBeDefined();
    expect(user).toHaveProperty('username', expectedUsername);
    expect(user).toHaveProperty('email', expectedEmail);
    expect(user).toHaveProperty('id', expect.any(String));
    expect(user).toHaveProperty('role', Role.User)
  };

  const checkEmailCode = (emailCode: EmailVerification, expectedEmail: string) => {
    expect(emailCode).toBeDefined();
    expect(emailCode).toHaveProperty('email', expectedEmail);
    expect(emailCode).toHaveProperty('code', expect.any(String));
    expect(emailCode).toHaveProperty('expiresAt', expect.any(Date));
  };

  const checkPasswordResetCode = (passwordResetCode: PasswordReset, expectedEmail: string) => {
    expect(passwordResetCode).toBeDefined();
    expect(passwordResetCode).toHaveProperty('email', expectedEmail);
    expect(passwordResetCode).toHaveProperty('code', expect.any(String));
    expect(passwordResetCode).toHaveProperty('expiresAt', expect.any(Date));
  };

  beforeAll(async () => {
    await cleanUpTestDB();
  });

  afterAll(async () => {
    await cleanUpTestDB();
  });

  describe('User Email Verification Tests', () => {
    beforeEach(async () => {
      await cleanUpTestDB();
    });
    afterEach(async () => {
      await cleanUpTestDB();
    });
    test('create email verification code', async () => {
      const { emailCode } = await User.createEmailVerificationCode(email);
      checkEmailCode(emailCode, email);
    });
    test('email verification code should be returned along with the code', async () => {
      const { emailCode, code } = await User.createEmailVerificationCode(email);
      checkEmailCode(emailCode, email);
      expect(code).toBeDefined();
      expect(typeof code).toBe('string');
    });
    test('email verification code should be hashed', async () => {
      const { emailCode, code } = await User.createEmailVerificationCode(email);
      checkEmailCode(emailCode, email);
      expect(emailCode.code).not.toBe(code);
      const hashedCode = TokenService.createHmacToken(code);
      expect(TokenService.timingSafeEqual(emailCode.code, hashedCode)).toBe(true);
    });
    test('Create new email verification code for existing email', async () => {
      const { emailCode: firstEmailCode } = await User.createEmailVerificationCode(email);
      checkEmailCode(firstEmailCode, email);

      const { emailCode: secondEmailCode } = await User.createEmailVerificationCode(email);
      checkEmailCode(secondEmailCode, email);

      expect(secondEmailCode.code).not.toBe(firstEmailCode.code);
    });
    test('Fail to create new email for invalid email', async () => {
      const invalidEmail = 'invalidemail';
      await expect(User.createEmailVerificationCode(invalidEmail)).rejects.toThrow(InvalidEmailError);
    });
  });

  describe('Create New User Tests', () => {
    let emailCode: EmailVerification | null = null;
    let code: string | null = null;
    beforeEach(async () => {
      // Clean up any existing users and email verification codes before each test
      await cleanUpTestDB();
      const { emailCode: newEmailCode, code: newCode } = await User.createEmailVerificationCode(email);
      checkEmailCode(newEmailCode, email);
      if(!newEmailCode?.code) {
        throw new Error('Email verification code not created in beforeEach');
      }
      emailCode = newEmailCode;
      code = newCode;
    });
    afterEach(async () => {
      // Clean up any existing users and email verification codes after each test
      await cleanUpTestDB();
    });
    test('Create new user', async () => {
      if(!emailCode?.code || !code) {
        throw new Error('Email verification code not available for creating new user');
      }
      const { user } = await User.createNewUser(username, email, code, password);
      checkUser(user, username, email);
    });
    test('Fail to create new user with invalid email verification code', async () => {
      const invalidCode = 'invalid-code';
      // creating new user with a non-existent email verification code should fail with vague message
      await expect(User.createNewUser(username, email, invalidCode, password)).rejects.toThrow(InvalidEmailVerificationError);
    });
    test('Fail to create new user with expired email verification code', async () => {
      if(!emailCode?.code || !code) {
        throw new Error('Email verification code not available for creating new user');
      }

      // Manually expire the email verification code
      emailCode.expiresAt = new Date(Date.now() - 1000);
      await EmailVerificationRepository.updateById(emailCode.id, emailCode);
      await expect(User.createNewUser(username, email, code, password)).rejects.toThrow(InvalidEmailVerificationError);
    });
    test('Fail the same with unregistered email and registered email with invalid code', async () => {
      const unregisteredEmail = 'unregistered@example.com';
      const registeredEmail = email;
      const invalidCode = 'invalid-code';
      
      if(!emailCode?.code || !code) {
        throw new Error('Email verification code not available for creating new user');
      }

      // Unregistered email with invalid code should fail
      await expect(User.createNewUser(username, unregisteredEmail, invalidCode, password)).rejects.toThrow(InvalidEmailVerificationError);
      await expect(User.createNewUser(username, unregisteredEmail, invalidCode, password)).rejects.toThrow("Invalid Email Verification Code");

      // Registering email with valid code
      await User.createNewUser(username, email, code, password);
  
      // Registered email with invalid code should fail
      await expect(User.createNewUser(username, registeredEmail, invalidCode, password)).rejects.toThrow(InvalidEmailVerificationError);
      await expect(User.createNewUser(username, registeredEmail, invalidCode, password)).rejects.toThrow("Invalid Email Verification Code");
    });
    test('Fail to create new user with existing email', async () => {
      if(!emailCode?.code || !code) {
        throw new Error('Email verification code not available for creating new user');
      }
      
      const { user } = await User.createNewUser(username, email, code, password);
      checkUser(user, username, email);
      const { emailCode:newEmailCode, code:newCode } = await User.createEmailVerificationCode(email);
      checkEmailCode(newEmailCode, email);
      await expect(User.createNewUser("newName123", email, newCode, password)).rejects.toThrow(UserExistsError);
      await expect(User.createNewUser("newName123", email, newCode, password)).rejects.toThrow(new UserExistsError("Email already taken"));
    });
    test('Fail to create new user with short username', async () => {
      if(!emailCode?.code || !code) {
        throw new Error('Email verification code not created');
      }

      await expect(User.createNewUser('a', email, code, password)).rejects.toThrow(InvalidUsernameError);
    });
    test('Fail to create new user with numbers only username', async () => {
      if(!emailCode?.code || !code) {
        throw new Error('Email verification code not created');
      }

      await expect(User.createNewUser('123456', email, code, password)).rejects.toThrow(InvalidUsernameError);
    });
    test('Fail to create new user with long username', async () => {
      if(!emailCode?.code || !code) {
        throw new Error('Email verification code not created');
      }

      await expect(User.createNewUser('a'.repeat(256), email, code, password)).rejects.toThrow(InvalidUsernameError);
    });
    test('Fail to create new user with empty username', async () => {
      if(!emailCode?.code || !code) {
        throw new Error('Email verification code not created');
      }

      await expect(User.createNewUser('', email, code, password)).rejects.toThrow(InvalidUsernameError);
    });
    test('Fail to create new user with existing username', async () => {
      if(!emailCode?.code || !code) {
        throw new Error('Email verification code not created');
      }
      
      const { user } = await User.createNewUser(username, email, code, password);
      checkUser(user, username, email);
      
      const { emailCode:newEmailCode, code: newCode } = await User.createEmailVerificationCode("secondEmail@example.com");
      checkEmailCode(newEmailCode, "secondEmail@example.com");

      if(!newCode) {
        throw new Error('Email verification code not created');
      }

      await expect(User.createNewUser(username, newEmailCode.email, newCode, password)).rejects.toThrow(UserExistsError);
    });
    test('Fail to create new user with invalid email', async () => {
      const { emailCode, code } = await User.createEmailVerificationCode(email);
      checkEmailCode(emailCode, email);

      if(!code) {
        throw new Error('Email verification code not created');
      }

      await expect(User.createNewUser(username, 'invalidEmail', code, password)).rejects.toThrow(InvalidEmailError);
    });
  });
  describe('Get User Authentication', () => {
    beforeEach(async () => {
      // Clean up any existing users and email verification codes before each test
      await cleanUpTestDB();
      const { emailCode: newEmailCode, code: newCode } = await User.createEmailVerificationCode(email);
      checkEmailCode(newEmailCode, email);
      const { user } = await User.createNewUser(username, email, newCode, password);
      checkUser(user, username, email);
    });
    afterEach(async () => {
      // Clean up any existing users and email verification codes after each test
      await cleanUpTestDB();
    });
    test('Successfully get user with valid username and password', async () => {
      const { userId } = await User.getUserWithUsernamePassword(username, password);
      expect(userId).toBeDefined();
      if(!userId) {
        throw new Error('User ID not created');
      }

      const { user } = await User.getUser(userId);
      checkUser(user, username, email);
    });
    test('Fail to get userId with invalid username and password', async () => {
      await expect(User.getUserWithUsernamePassword('invalidUsername', 'invalidPassword')).rejects.toThrow(InvalidCredentialsError);
    });
    test('Fail to get jwt with valid username and wrong password', async () => {
      await expect(User.getUserWithUsernamePassword(username, 'WrongPass!123')).rejects.toThrow(InvalidCredentialsError);
    });
    test('Unknown username and wrong password fail the same way', async () => {
      const unknownUser = await User.getUserWithUsernamePassword('ghostuser', password).catch((e: unknown) => e);
      const wrongPassword = await User.getUserWithUsernamePassword(username, 'WrongPass!123').catch((e: unknown) => e);
      expect(unknownUser).toBeInstanceOf(InvalidCredentialsError);
      expect(wrongPassword).toBeInstanceOf(InvalidCredentialsError);
      expect((unknownUser as Error).message).toBe((wrongPassword as Error).message);
    });
    test('Fail to get user with invalid UserId', async () => {
      const invalidUserId = randomUUID();
      await expect(User.getUser(invalidUserId)).rejects.toThrow(InvalidUserIdError);
    });
  });
  describe('Update Username', () => {
    beforeEach(async () => {
      // Clean up any existing test data before each test
      await cleanUpTestDB();
      const { emailCode, code } = await User.createEmailVerificationCode(email);
      checkEmailCode(emailCode, email);
      if(!code) {
        throw new Error('Email verification code not created');
      }
      const { user } = await User.createNewUser(username, email, code, password);
      checkUser(user, username, email);
    });
    afterEach(async () => {
      // Clean up any test data after each test in this describe block
      await cleanUpTestDB();
    });
    test('Update username successfully', async () => {
      const { userId } = await User.getUserWithUsernamePassword(username, password);
      expect(userId).toBeDefined();

      const newUsername = 'updatedUsername';
      const { user } = await User.updateUsername(newUsername, userId);
      checkUser(user, newUsername, email);
    });
    test('Fail to update username with invalid userId', async () => {
      const newUsername = 'updatedUsername';
      const invalidUserId = randomUUID();
      await expect(User.updateUsername(newUsername, invalidUserId)).rejects.toThrow(InvalidUserIdError);
    });
    test('Fail to update username with empty userId', async () => {
      const newUsername = 'updatedUsername';
      await expect(User.updateUsername(newUsername, '')).rejects.toThrow(InvalidUserIdError);
    });
    test('Fail to update username with missing userId', async () => {
      const newUsername = 'updatedUsername';
      await expect(User.updateUsername(newUsername, undefined as any)).rejects.toThrow(InvalidUserIdError);
    });
    test('Fail to update username with empty new username', async () => {
      const { userId } = await User.getUserWithUsernamePassword(username, password);
      expect(userId).toBeDefined();
      const newUsername = '';
      await expect(User.updateUsername(newUsername, userId)).rejects.toThrow(InvalidUsernameError);
    });
    test('Fail to update username with missing new username', async () => {
      const { userId } = await User.getUserWithUsernamePassword(username, password);
      expect(userId).toBeDefined();
      const newUsername = undefined as any;
      await expect(User.updateUsername(newUsername, userId)).rejects.toThrow(InvalidUsernameError);
    });
    test('Fail to update username with invalid new username', async () => {
      const { userId } = await User.getUserWithUsernamePassword(username, password);
      expect(userId).toBeDefined();
      const newUsername = '123invalid@username';
      await expect(User.updateUsername(newUsername, userId)).rejects.toThrow(InvalidUsernameError);
    });
    test('Fail to update username with too short new username', async () => {
      const { userId } = await User.getUserWithUsernamePassword(username, password);
      expect(userId).toBeDefined();
      const newUsername = 'ab';
      await expect(User.updateUsername(newUsername, userId)).rejects.toThrow(InvalidUsernameError);
    });
    test('Fail to update username with too long new username', async () => {
      const { userId } = await User.getUserWithUsernamePassword(username, password);
      expect(userId).toBeDefined();
      const newUsername = 'a'.repeat(51); // Assuming max length is 50
      await expect(User.updateUsername(newUsername, userId)).rejects.toThrow(InvalidUsernameError);
    });
  });
  describe('Update Email', () => {
    // Add tests for updating email here
    beforeEach(async () => {
      // Clean up any existing test data before each test
      await cleanUpTestDB();
      const { emailCode, code } = await User.createEmailVerificationCode(email);
      checkEmailCode(emailCode, email);
      const { user } = await User.createNewUser(username, email, code, password);
      checkUser(user, username, email)
      for(let i = 0; i < 3; i++){
        await Session.createSession(user.id);
      }
    });
    afterEach(async () => {
      // Clean up any test data after each test in this describe block
      await cleanUpTestDB();
    });
    test('Successfully update email with valid new email', async () => {
      const { userId } = await User.getUserWithUsernamePassword(username, password);
      expect(userId).toBeDefined();
      
      const newEmail = 'newemail@example.com';
      const { emailCode, code } = await User.createEmailVerificationCode(newEmail);
      checkEmailCode(emailCode, newEmail);
      const { user } = await User.updateEmail(newEmail, code, password, userId);
      checkUser(user, username, newEmail);

      const sessions = await SessionRepository.findByUserId(user.id);
      expect(sessions.length).toBe(3);
      expect(sessions.every(session => session.revoked)).toBe(true);
      
    });
    test('Fail to update email with no email verification code', async () => {
      const { userId } = await User.getUserWithUsernamePassword(username, password);
      expect(userId).toBeDefined();

      const newEmail = 'newemail@example.com';
      await expect(User.updateEmail(newEmail, '', password, userId)).rejects.toThrow(EmailVerificationNotFoundError);
      
      // check that email is not updated
      const { user } = await User.getUser(userId);
      checkUser(user, username, email);

      const sessions = await SessionRepository.findByUserId(user.id);
      expect(sessions.length).toBe(3);
      expect(sessions.every(session => !session.revoked)).toBe(true);
    });
    test('Fail to update email with invalid email verification code', async () => {
      const { userId } = await User.getUserWithUsernamePassword(username, password);
      expect(userId).toBeDefined();
      
      const newEmail = 'newemail@example.com';
      await expect(User.updateEmail(newEmail, 'invalidcode', password, userId)).rejects.toThrow(EmailVerificationNotFoundError);

      // check that email is not updated
      const { user } = await User.getUser(userId);
      checkUser(user, username, email);

      const sessions = await SessionRepository.findByUserId(user.id);
      expect(sessions.length).toBe(3);
      expect(sessions.every(session => !session.revoked)).toBe(true);
      
    });
    test('Fail to update email with invalid email format', async () => {
      const { userId } = await User.getUserWithUsernamePassword(username, password);
      expect(userId).toBeDefined();

      const { emailCode, code } = await User.createEmailVerificationCode(email);
      checkEmailCode(emailCode, email);
      const newEmail = 'invalidemail';
      await expect(User.updateEmail(newEmail, code, password, userId)).rejects.toThrow(InvalidEmailError);

      // check that email is not updated
      const { user } = await User.getUser(userId);
      checkUser(user, username, email);
      
      const sessions = await SessionRepository.findByUserId(user.id);
      expect(sessions.length).toBe(3);
      expect(sessions.every(session => !session.revoked)).toBe(true);
    });
    test('Fail to update email with expired email verification code', async () => {
      const { userId } = await User.getUserWithUsernamePassword(username, password);
      expect(userId).toBeDefined();
      const newEmail = 'newemail@example.com';
      const { emailCode, code } = await User.createEmailVerificationCode(newEmail);
      checkEmailCode(emailCode, newEmail);
      // Manually expire the email code
      emailCode.expiresAt = new Date(Date.now() - 1000);
      await EmailVerificationRepository.updateById(emailCode.id, emailCode);
      await expect(User.updateEmail(newEmail, code, password, userId)).rejects.toThrow(InvalidEmailVerificationError);
      
      // check that email is not updated
      const { user } = await User.getUser(userId);
      checkUser(user, username, email);
      
      const sessions = await SessionRepository.findByUserId(user.id);
      expect(sessions.length).toBe(3);
      expect(sessions.every(session => !session.revoked)).toBe(true);
    });
    test('Fail to update email with incorrect password', async () => {
      const { userId } = await User.getUserWithUsernamePassword(username, password);
      expect(userId).toBeDefined();

      const newEmail = 'newemail@example.com';
      const { emailCode, code } = await User.createEmailVerificationCode(newEmail);
      checkEmailCode(emailCode, newEmail);
      await expect(User.updateEmail(newEmail, code, 'wrongPassword', userId)).rejects.toThrow(InvalidPasswordError);
      await expect(User.updateEmail(newEmail, code, '', userId)).rejects.toThrow(InvalidPasswordError);

      // check that email is not updated
      const { user } = await User.getUser(userId);
      checkUser(user, username, email);
      
      const sessions = await SessionRepository.findByUserId(user.id);
      expect(sessions.length).toBe(3);
      expect(sessions.every(session => !session.revoked)).toBe(true);
    });
    test('Fail to update email with email already taken', async () => {
      const { userId } = await User.getUserWithUsernamePassword(username, password);
      expect(userId).toBeDefined();

      const newEmail = 'newemail@example.com';
      const newUsername = 'newUsername';
      const newPassword = 'newPassword!123';
      const { emailCode, code } = await User.createEmailVerificationCode(newEmail);
      checkEmailCode(emailCode, newEmail);
      const { user: newUser } = await User.createNewUser(newUsername, newEmail, code, newPassword);
      checkUser(newUser, newUsername, newEmail);
      for(let i = 0; i < 3; i++) {
        await Session.createSession(newUser.id);
      }

      //Create emailCode for updating email
      const { emailCode: anotherEmailCode, code: anotherCode } = await User.createEmailVerificationCode(newEmail);
      checkEmailCode(anotherEmailCode, newEmail);
      
      await expect(User.updateEmail(newEmail, anotherCode, password, userId)).rejects.toThrow(UserExistsError);
      await expect(User.updateEmail(newEmail, anotherCode, password, userId)).rejects.toThrow(new UserExistsError("Email already taken"));
      // check that email is not updated
      const { user } = await User.getUser(userId);
      checkUser(user, username, email);

      // Authenticate as the new user to verify their email and username remain correct
      const { userId: newUserId } = await User.getUserWithUsernamePassword(newUsername, newPassword);
      expect(newUserId).toBeDefined();
      const { user: otherUser } = await User.getUser(newUserId);
      checkUser(otherUser, newUsername, newEmail);
      
      const sessions = await SessionRepository.findByUserId(newUserId);
      expect(sessions.length).toBe(3);
      expect(sessions.every(session => !session.revoked)).toBe(true);

    });
  });
  describe('Update Password', () => {
    beforeEach(async () => {
      await cleanUpTestDB();
      const { emailCode, code } = await User.createEmailVerificationCode(email);
      checkEmailCode(emailCode, email);
      const { user } = await User.createNewUser(username, email, code, password);
      checkUser(user, username, email);
      for(let i = 0; i < 3; i++){
        await Session.createSession(user.id);
      }
    });
    afterEach(async () => {
      await cleanUpTestDB();
    });
    // TODO: Figure out why update password has high latency 300ms
    test('Successfully update password', async () => {
      const { userId } = await User.getUserWithUsernamePassword(username, password);
      expect(userId).toBeDefined();
      const newPassword = 'newPassword!123';
      const { user } = await User.updatePassword(password, newPassword, userId);
      checkUser(user, username, email);
      const { userId: newUserId } = await User.getUserWithUsernamePassword(username, newPassword);
      expect(newUserId).toBeDefined();
      const { user: newUser } = await User.getUser(newUserId);
      checkUser(newUser, username, email);
      const sessions = await SessionRepository.findByUserId(newUserId);
      expect(sessions.length).toBe(3);
      expect(sessions.every(session => session.revoked)).toBe(true);
    });
    test('Fail to update password with incorrect current password', async () => {
      const { userId } = await User.getUserWithUsernamePassword(username, password);
      expect(userId).toBeDefined();

      const newPassword = 'newPassword!123';
      await expect(User.updatePassword('wrongPassword', newPassword, userId)).rejects.toThrow(InvalidPasswordError);
      const sessions = await SessionRepository.findByUserId(userId);
      expect(sessions.length).toBe(3);
      expect(sessions.every(session => !session.revoked)).toBe(true);
    });
    test('Fail to update password with missing userId', async () => {
      const newPassword = 'newPassword!123';
      await expect(User.updatePassword(password, newPassword, '')).rejects.toThrow(InvalidUserIdError);
    });
    test('Fail to update password with missing current password', async () => {
      const { userId } = await User.getUserWithUsernamePassword(username, password);
      expect(userId).toBeDefined();

      const newPassword = 'newPassword!123';
      await expect(User.updatePassword('', newPassword, userId)).rejects.toThrow(InvalidPasswordError);
      const sessions = await SessionRepository.findByUserId(userId);
      expect(sessions.length).toBe(3);
      expect(sessions.every(session => !session.revoked)).toBe(true);
    });
    test('Fail to update password with missing new password', async () => {
      const { userId } = await User.getUserWithUsernamePassword(username, password);
      expect(userId).toBeDefined();

      await expect(User.updatePassword(password, '', userId)).rejects.toThrow(InvalidPasswordError);
      const sessions = await SessionRepository.findByUserId(userId);
      expect(sessions.length).toBe(3);
      expect(sessions.every(session => !session.revoked)).toBe(true);
    });
    test('Fail to update password with incorrect userId', async () => {
      const { userId } = await User.getUserWithUsernamePassword(username, password);
      expect(userId).toBeDefined();

      const newPassword = 'newPassword!123';
      await expect(User.updatePassword(password, newPassword, 'invalidUserId')).rejects.toThrow(InvalidUserIdError);
      const sessions = await SessionRepository.findByUserId(userId);
      expect(sessions.length).toBe(3);
      expect(sessions.every(session => !session.revoked)).toBe(true);
    });
    test('Fail to update password with same as current password', async () => {
      const { userId } = await User.getUserWithUsernamePassword(username, password);
      expect(userId).toBeDefined();

      await expect(User.updatePassword(password, password, userId)).rejects.toThrow(InvalidPasswordError);
      const sessions = await SessionRepository.findByUserId(userId);
      expect(sessions.length).toBe(3);
      expect(sessions.every(session => !session.revoked)).toBe(true);
    });
    test('Fail to update password with invalid new password', async () => {
      const { userId } = await User.getUserWithUsernamePassword(username, password);
      expect(userId).toBeDefined();

      const invalidNewPassword = 'password';
      await expect(User.updatePassword(password, invalidNewPassword, userId)).rejects.toThrow(InvalidPasswordError);
      const sessions = await SessionRepository.findByUserId(userId);
      expect(sessions.length).toBe(3);
      expect(sessions.every(session => !session.revoked)).toBe(true);
    });
  });
  describe('Create Password Reset Code', () => {
    beforeEach(async () => {
      // Any setup needed before each test in this describe block
      await cleanUpTestDB()
      const { emailCode, code } = await User.createEmailVerificationCode(email);
      await checkEmailCode(emailCode, email);
      const { user } = await User.createNewUser(username, email, code, password);
      await checkUser(user, username, email);
    });
    afterEach(async () => {
      // Any cleanup needed after each test in this describe block
      await cleanUpTestDB();
    });
    test('Successfully create password reset code', async () => {
      const { passwordResetCode, code } = await User.createPasswordResetCode(email);
      checkPasswordResetCode(passwordResetCode, email);
      expect(code).toBeDefined();
    });
    test('Password reset code is hashed before saving', async () => {
      const { passwordResetCode, code } = await User.createPasswordResetCode(email);
      expect(passwordResetCode.code).not.toBe(code);
      expect(passwordResetCode.code).toHaveLength(64); // Assuming the hashed code has a fixed length, e.g., 64 characters for SHA-256  
      expect(TokenService.hashToken(code)).toBe(passwordResetCode.code);
    });
    test('Fail to create password reset code with invalid email', async () => {
      await expect(User.createPasswordResetCode('invalidEmail')).rejects.toThrow(InvalidEmailError);
    });
    test('Fail to create password reset code for non-existent user email', async () => {
      await expect(User.createPasswordResetCode('invalid@example.com')).rejects.toThrow(UserNotFoundError);
    });
    test('Fail to create password reset code with empty email', async () => {
      await expect(User.createPasswordResetCode('')).rejects.toThrow(InvalidEmailError);
    });
    test('Fail to create password reset code with whitespace email', async () => {
      await expect(User.createPasswordResetCode('   ')).rejects.toThrow(InvalidEmailError);
    });
  });
  describe('Reset Password', () => {
    let passwordResetCode: PasswordReset;
    let nonHashedCode: string;
    let user: UserEntity;
    beforeEach(async () => {
      await cleanUpTestDB();
      const { emailCode, code } = await User.createEmailVerificationCode(email);
      checkEmailCode(emailCode, email); // code is now used in createNewUser
      const { user: newUser } = await User.createNewUser(username, email, code, password);
      checkUser(newUser, username, email);
      user = newUser;
      const { passwordResetCode: prc, code: prcCode } = await User.createPasswordResetCode(email);
      checkPasswordResetCode(prc, email);
      passwordResetCode = prc;
      nonHashedCode = prcCode; // Assign the code from the destructured result to the outer variable
      for(let i = 0; i < 3; i++){
        await Session.createSession(newUser.id);
      }
    });
    afterEach(async () => {
      await cleanUpTestDB();
    });
    test('Successfully reset password with valid code', async () => {
      const { user } = await User.resetPassword('newPassword!123', nonHashedCode);
      checkUser(user, username, email);
      const { userId } = await User.getUserWithUsernamePassword(username, 'newPassword!123');
      expect(userId).toBeDefined();

      const { user: fetchedUser } = await User.getUser(userId);
      checkUser(fetchedUser, username, email);
      const sessions = await SessionRepository.findByUserId(fetchedUser.id);
      expect(sessions.length).toBe(3);
      expect(sessions.every(session => session.revoked)).toBe(true);
    });
    test('Fail to reset password with invalid code', async () => {
      await expect(User.resetPassword('newPassword!123', 'invalidCode')).rejects.toThrow(InvalidPasswordResetCodeError);
      await expect(User.resetPassword('newPassword!123', 'invalidCode')).rejects.toThrow("Password reset code is either invalid, expired, or does not exist. Request a new password reset code.");
      const sessions = await SessionRepository.findByUserId(user.id);
      expect(sessions.length).toBe(3);
      expect(sessions.every(session => !session.revoked)).toBe(true);
    });
    test('Fail to reset password with empty code', async () => {
      await expect(User.resetPassword('newPassword!123', '')).rejects.toThrow(InvalidPasswordResetCodeError);
      await expect(User.resetPassword('newPassword!123', '')).rejects.toThrow("Password reset code is either invalid, expired, or does not exist. Request a new password reset code.");
      const sessions = await SessionRepository.findByUserId(user.id);
      expect(sessions.length).toBe(3);
      expect(sessions.every(session => !session.revoked)).toBe(true);
    });
    test('Fail to reset password with whitespace code', async () => {
      await expect(User.resetPassword('newPassword!123', '   ')).rejects.toThrow(InvalidPasswordResetCodeError);
      await expect(User.resetPassword('newPassword!123', '   ')).rejects.toThrow("Password reset code is either invalid, expired, or does not exist. Request a new password reset code.");
      const sessions = await SessionRepository.findByUserId(user.id);
      expect(sessions.length).toBe(3);
      expect(sessions.every(session => !session.revoked)).toBe(true);
    });
    test('Fail to reset password with expired code', async () => {
      // Simulate code expiration
      passwordResetCode.expiresAt = new Date(Date.now() - 1000); // Set expiration to 1 second in the past
      await PasswordResetRepository.updateById(passwordResetCode.id, passwordResetCode);
      await expect(User.resetPassword('newPassword!123', nonHashedCode)).rejects.toThrow(InvalidPasswordResetCodeError);
      await expect(User.resetPassword('newPassword!123', nonHashedCode)).rejects.toThrow("Password reset code is either invalid, expired, or does not exist. Request a new password reset code.");
      const sessions = await SessionRepository.findByUserId(user.id);
      expect(sessions.length).toBe(3);
      expect(sessions.every(session => !session.revoked)).toBe(true);
    });
    test('Fail to reset password with invalid email', async () => {
      await expect(User.createPasswordResetCode('invalidEmail')).rejects.toThrow(InvalidEmailError);
      const sessions = await SessionRepository.findByUserId(user.id);
      expect(sessions.length).toBe(3);
      expect(sessions.every(session => !session.revoked)).toBe(true);
    });
    test('Fail to reset password with non-existent email', async () => {
      await expect(User.createPasswordResetCode('nonexistent@example.com')).rejects.toThrow(UserNotFoundError);
      const sessions = await SessionRepository.findByUserId(user.id);
      expect(sessions.length).toBe(3);
      expect(sessions.every(session => !session.revoked)).toBe(true);
    });
    test('Fail to reset password with invalid new password', async () => {
      await expect(User.resetPassword('password', nonHashedCode)).rejects.toThrow(InvalidPasswordError);
      const sessions = await SessionRepository.findByUserId(user.id);
      expect(sessions.length).toBe(3);
      expect(sessions.every(session => !session.revoked)).toBe(true);
    });
    test('Fail to reset password with same as old password', async () => {
      await expect(User.resetPassword(password, nonHashedCode)).rejects.toThrow(InvalidPasswordError);
      const sessions = await SessionRepository.findByUserId(user.id);
      expect(sessions.length).toBe(3);
      expect(sessions.every(session => !session.revoked)).toBe(true);
    });
    test('Fail to reset password after successful reset', async () => {
      const { code } = await User.createPasswordResetCode(email);
      const newPassword = 'newPassword!123';
      await User.resetPassword(newPassword, code);
      const sessions = await SessionRepository.findByUserId(user.id);
      expect(sessions.length).toBe(3);
      expect(sessions.every(session => session.revoked)).toBe(true);
      await expect(User.resetPassword('anotherNewPassword!123', code)).rejects.toThrow(InvalidPasswordResetCodeError);
      await expect(User.resetPassword('anotherNewPassword!123', code)).rejects.toThrow("Password reset code is either invalid, expired, or does not exist. Request a new password reset code.");
    });
  });
  describe('Delete User', () => {
    beforeEach(async () => {
      await cleanUpTestDB();
      
      const { emailCode, code } = await User.createEmailVerificationCode(email);
      checkEmailCode(emailCode, email);

      const { user } = await User.createNewUser(username, email, code, password);
      checkUser(user, username, email);
    });
    afterEach(async () => {
      await cleanUpTestDB();
    });
    test('Delete user successfully', async () => {
      const { userId } = await User.getUserWithUsernamePassword(username, password);
      expect(userId).toBeDefined();
      await User.deleteUser(userId);
      await expect(User.getUser(userId)).rejects.toThrow(InvalidUserIdError);
    });
    test('Fail to delete user with invalid UserId', async () => {
      await expect(User.deleteUser('invalidUserId')).rejects.toThrow(InvalidUserIdError);
      const { userId } = await User.getUserWithUsernamePassword(username, password);  
      expect(userId).toBeDefined();

      const { user } = await User.getUser(userId);
      checkUser(user, username, email);
    });
    test('Fail to delete user with valid UserId but already deleted user', async () => {
      const { userId } = await User.getUserWithUsernamePassword(username, password);
      expect(userId).toBeDefined();
      
      await User.deleteUser(userId);
      await expect(User.deleteUser(userId)).rejects.toThrow(InvalidUserIdError);
    });
    test('Fail to delete user with empty UserId', async () => {
      await expect(User.deleteUser('')).rejects.toThrow(InvalidUserIdError);
    });
  });
  describe('Profile Photo Metadata', () => {
    beforeEach(async () => {
      await cleanUpTestDB();

      const { emailCode, code } = await User.createEmailVerificationCode(email);
      checkEmailCode(emailCode, email);
      const { user } = await User.createNewUser(username, email, code, password);
      checkUser(user, username, email);
    });
    afterEach(async () => {
      await cleanUpTestDB();
    });

    test('Save profile photo metadata', async () => {
      const { userId } = await User.getUserWithUsernamePassword(username, password);

      const { photoMetadata } = await User.saveProfilePhotoMetadata('profile.jpg', 1024, '/path/to/profile.jpg', userId);

      expect(photoMetadata).toMatchObject({
        filename: 'profile.jpg',
        size: 1024,
        trait: Trait.PROFILE
      });
      expect(photoMetadata.id).toEqual(expect.any(String));
      expect(photoMetadata.userId).toEqual((await User.getUser(userId)).user.id);
    });

    test('Get profile photo metadata', async () => {
      const { userId } = await User.getUserWithUsernamePassword(username, password);
      const savedPhoto = await User.saveProfilePhotoMetadata('profile.jpg', 1024, '/path/to/profile.jpg', userId);

      const { photoMetadata } = await User.getProfilePhotoMetadata(userId);

      expect(photoMetadata).toEqual(savedPhoto.photoMetadata);
    });

    test('Fail to save profile photo metadata with invalid UserId', async () => {
      await expect(
        User.saveProfilePhotoMetadata('profile.jpg', 1024, '/path/to/profile.jpg', 'invalidUserId')
      ).rejects.toThrow(InvalidUserIdError);
    });

    test('Fail to get profile photo metadata when none exists', async () => {
      const { userId } = await User.getUserWithUsernamePassword(username, password);
      await expect(User.getProfilePhotoMetadata(userId)).rejects.toThrow(PhotoMetadataNotFoundError);
    });

    test('Fail to get profile photo metadata with invalid UserId', async () => {
      await expect(User.getProfilePhotoMetadata('invalidUserId')).rejects.toThrow(InvalidUserIdError);
    });
  });

  describe('Admin User Tests', () => {
    const adminUsername = 'adminuser123';
    const adminEmail = 'admin@example.com';
    let adminUserId: string;
    let regularUserId: string;

    const createUser = async (name: string, mail: string) => {
      const { emailCode, code } = await User.createEmailVerificationCode(mail);
      checkEmailCode(emailCode, mail);
      const { user } = await User.createNewUser(name, mail, code, password);
      return user;
    };

    beforeEach(async () => {
      await cleanUpTestDB();
      const admin = await createUser(adminUsername, adminEmail);
      await UserRepository.updateById(admin.id, { role: Role.Admin });
      await createUser(username, email);
      adminUserId = (await User.getUserWithUsernamePassword(adminUsername, password)).userId;
      regularUserId = (await User.getUserWithUsernamePassword(username, password)).userId;
    });
    afterEach(async () => {
      await cleanUpTestDB();
    });

    describe('adminFindUsers', () => {
      test('Admin can list all users', async () => {
        const { users, count } = await User.adminFindUsers(adminUserId, 0, 10);
        expect(users).toHaveLength(2);
        expect(users.map(u => u.username).sort()).toEqual([adminUsername, username].sort());
        expect(count).toBe(2);
      });
      test('Respects limit', async () => {
        const { users, count } = await User.adminFindUsers(adminUserId, 0, 1);
        expect(users).toHaveLength(1);
        expect(users[0]?.username).toBe(adminUsername);
        expect(count).toBe(2);
      });
      test('Respects offset', async () => {
        const all = await User.adminFindUsers(adminUserId, 0, 10);
        const rest = await User.adminFindUsers(adminUserId, 1, 10);
        expect(all.count).toBe(2);
        expect(rest.users).toHaveLength(1);
        expect(rest.count).toBe(2);
        expect(all.users.map(u => u.id)).toContain(rest.users[0]!.id);
      });
      test('Invalid offset or limit', async () => {
        await expect(User.adminFindUsers(adminUserId, -1, 10)).rejects.toThrow(InvalidOffsetOrLimitError);
        await expect(User.adminFindUsers(adminUserId, 0, 0)).rejects.toThrow(InvalidOffsetOrLimitError);
        await expect(User.adminFindUsers(adminUserId, 0, 101)).rejects.toThrow(InvalidOffsetOrLimitError);
        await expect(User.adminFindUsers(adminUserId, 1.5, 10)).rejects.toThrow(InvalidOffsetOrLimitError);
        await expect(User.adminFindUsers(adminUserId, 0, 1.5)).rejects.toThrow(InvalidOffsetOrLimitError);
        await expect(User.adminFindUsers(adminUserId, -1.5, 10)).rejects.toThrow(InvalidOffsetOrLimitError);
        await expect(User.adminFindUsers(adminUserId, 0, -1.5)).rejects.toThrow(InvalidOffsetOrLimitError);
      });
      test('Returns empty list when offset exceeds user count', async () => {
        const result = await User.adminFindUsers(adminUserId, 10, 10);
        expect(result.users).toEqual([]);
        expect(result.count).toBe(2);
      });
      test('Fail with invalid UserId', async () => {
        await expect(User.adminFindUsers('invalidUserId', 0, 10)).rejects.toThrow(InvalidUserIdError);
      });
      test('Fail when userID no longer exists', async () => {
        await UserRepository.deleteById(regularUserId);
        await expect(User.adminFindUsers(regularUserId, 0, 10)).rejects.toThrow(InvalidUserIdError);
      });
      test('Fail for non-admin user', async () => {
        await expect(User.adminFindUsers(regularUserId, 0, 10)).rejects.toThrow(ForbiddenError);
      });
    });

    describe('adminSearchUsers', () => {
      test('Admin can search for a partial username', async () => {
        const { users } = await User.adminSearchUsers(adminUserId, 'stuser');
        expect(users.map(u => u.id)).toEqual([regularUserId]);
        expect(users[0]?.username).toBe(username);
      });
      test('Returns all users matching the query', async () => {
        const { users } = await User.adminSearchUsers(adminUserId, 'user123');
        expect(users.map(u => u.username).sort()).toEqual([adminUsername, username].sort());
      });
      test('Fail with query shorter than 3 characters', async () => {
        await expect(User.adminSearchUsers(adminUserId, 'us')).rejects.toThrow(InvalidQueryError);
      });
      test('Returns no users when no username matches', async () => {
        await expect(User.adminSearchUsers(adminUserId, 'missing')).resolves.toEqual({ users: [] });
      });
      test('Searches usernames rather than emails', async () => {
        await expect(User.adminSearchUsers(adminUserId, '@example.com')).resolves.toEqual({ users: [] });
      });
      test('Fail with empty query', async () => {
        await expect(User.adminSearchUsers(adminUserId, '')).rejects.toThrow(InvalidQueryError);
      });
      test('Fail with invalid UserId', async () => {
        await expect(User.adminSearchUsers('invalidUserId', 'user')).rejects.toThrow(InvalidUserIdError);
      });
      test('Fail when userId no longer exists', async () => {
        await UserRepository.deleteById(regularUserId);
        await expect(User.adminSearchUsers(regularUserId, 'user')).rejects.toThrow(InvalidUserIdError);
      });
      test('Fail for non-admin user', async () => {
        await expect(User.adminSearchUsers(regularUserId, 'user')).rejects.toThrow(ForbiddenError);
      });
    });

    describe('adminDeleteUser', () => {
      test('Admin can delete a user', async () => {
        await expect(User.adminDeleteUser(adminUserId, regularUserId)).resolves.toEqual({ user: expect.any(Object) });
        expect(await UserRepository.findOneById(regularUserId)).toBeNull();
        const { users, count } = await User.adminFindUsers(adminUserId, 0, 10);
        expect(users.map(u => u.username)).toEqual([adminUsername]);
        expect(count).toBe(1);
      });
      test('Deleting a non-existent user does not throw', async () => {
        await expect(
          User.adminDeleteUser(adminUserId, '00000000-0000-0000-0000-000000000000')
        ).resolves.toEqual({ user: null });
        const { users, count } = await User.adminFindUsers(adminUserId, 0, 10);
        expect(users).toHaveLength(2);
        expect(count).toBe(2);
      });
      test('Fail with invalid UserId', async () => {
        const invalidUserId = randomUUID();
        await expect(User.adminDeleteUser(invalidUserId, regularUserId)).rejects.toThrow(UserNotFoundError);
        expect(await UserRepository.findOneById(regularUserId)).not.toBeNull();
      });
      test('Fail when userId no longer exists', async () => {
        await UserRepository.deleteById(regularUserId);
        await expect(User.adminDeleteUser(regularUserId, regularUserId)).rejects.toThrow(UserNotFoundError);
      });
      test('Fail for non-admin user', async () => {
        await expect(User.adminDeleteUser(regularUserId, regularUserId)).rejects.toThrow(ForbiddenError);
        expect(await UserRepository.findOneById(regularUserId)).not.toBeNull();
      });
    });
  });

  // Error messages are sent to the client and written to logs, so they must never contain
  // what the user typed: passwords, codes, emails or usernames.
  describe('Error messages do not leak user input', () => {
    // Fails the regex (no special character) but is distinctive enough to search for.
    const badPassword = 'NoSpecialChar123';

    const expectNoLeak = async (action: Promise<unknown>, errorType: new (...args: any[]) => Error, ...secrets: string[]) => {
      const err = await action.then(
        () => { throw new Error('Expected the action to fail'); },
        (e: unknown) => e
      );
      expect(err).toBeInstanceOf(errorType);
      const message = (err as Error).message;
      for (const secret of secrets) {
        expect(message).not.toContain(secret);
      }
    };

    const createTestUser = async () => {
      const { emailCode, code } = await User.createEmailVerificationCode(email);
      checkEmailCode(emailCode, email);
      await User.createNewUser(username, email, code, password);
      const { userId } = await User.getUserWithUsernamePassword(username, password);
      return userId;
    };

    beforeEach(async () => {
      await cleanUpTestDB();
    });
    afterEach(async () => {
      await cleanUpTestDB();
    });

    test('Invalid password at registration is not in the message', async () => {
      await expectNoLeak(
        User.createNewUser(username, email, '123456', badPassword),
        InvalidPasswordError, badPassword, email
      );
    });
    test('Invalid email at registration is not in the message', async () => {
      await expectNoLeak(
        User.createNewUser(username, 'not-an-email', '123456', password),
        InvalidEmailError, 'not-an-email', password
      );
    });
    test('Invalid email when requesting a code is not in the message', async () => {
      await expectNoLeak(User.createEmailVerificationCode('leaky-email'), InvalidEmailError, 'leaky-email');
    });
    test('Wrong verification code is not in the message', async () => {
      await User.createEmailVerificationCode(email);
      await expectNoLeak(
        User.createNewUser(username, email, '999999', password),
        InvalidEmailVerificationError, '999999', email, password
      );
    });
    test('Invalid new password on update is not in the message', async () => {
      const userId = await createTestUser();
      await expectNoLeak(User.updatePassword(password, badPassword, userId), InvalidPasswordError, badPassword, password);
    });
    test('Wrong old password on update is not in the message', async () => {
      const userId = await createTestUser();
      await expectNoLeak(User.updatePassword('WrongOld!123', 'NewPassword!123', userId), InvalidPasswordError, 'WrongOld!123', 'NewPassword!123');
    });
    test('Unknown username at login is not in the message', async () => {
      await expectNoLeak(User.getUserWithUsernamePassword('ghostuser', password), InvalidCredentialsError, 'ghostuser', password);
    });
    test('Wrong password at login is not in the message', async () => {
      await createTestUser();
      await expectNoLeak(User.getUserWithUsernamePassword(username, 'WrongPass!123'), InvalidCredentialsError, 'WrongPass!123', username);
    });
    test('Unknown email on password reset request is not in the message', async () => {
      await expectNoLeak(User.createPasswordResetCode('ghost@example.com'), UserNotFoundError, 'ghost@example.com');
    });
    test('Invalid email on password reset request is not in the message', async () => {
      await expectNoLeak(User.createPasswordResetCode('leaky-email'), InvalidEmailError, 'leaky-email');
    });
    test('Unknown reset code is not in the message', async () => {
      await expectNoLeak(User.resetPassword('NewPassword!123', '424242'), InvalidPasswordResetCodeError, '424242', 'NewPassword!123');
    });
    test('Invalid new password on reset is not in the message', async () => {
      await createTestUser();
      const { code } = await User.createPasswordResetCode(email);
      await expectNoLeak(
        User.resetPassword(badPassword, code),
        InvalidPasswordError, badPassword, code, email
      );
    });
    test('Expired reset code is not in the message', async () => {
      await createTestUser();
      const { code, passwordResetCode } = await User.createPasswordResetCode(email);
      passwordResetCode.expiresAt = new Date(Date.now() - 1000);
      await PasswordResetRepository.updateById(passwordResetCode.id, passwordResetCode);
      await expectNoLeak(
        User.resetPassword('NewPassword!123', code),
        InvalidPasswordResetCodeError, code
      );
    });
  });
});
