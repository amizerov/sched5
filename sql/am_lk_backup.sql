-- MySQL dump 10.19  Distrib 10.3.39-MariaDB, for debian-linux-gnu (x86_64)
--
-- Host: localhost    Database: lk
-- ------------------------------------------------------
-- Server version	10.3.39-MariaDB-0+deb10u2

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Table structure for table `administration_staff`
--

DROP TABLE IF EXISTS `administration_staff`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `administration_staff` (
  `administration_staff_id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `first_name` varchar(40) NOT NULL,
  `middle_name` varchar(40) DEFAULT NULL,
  `last_name` varchar(40) NOT NULL,
  `is_deleted` tinyint(1) NOT NULL DEFAULT 0,
  `created_at` int(11) DEFAULT NULL,
  `updated_at` int(11) DEFAULT NULL,
  `uid` varchar(6) DEFAULT NULL,
  PRIMARY KEY (`administration_staff_id`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8 COLLATE=utf8_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `administration_staff`
--

LOCK TABLES `administration_staff` WRITE;
/*!40000 ALTER TABLE `administration_staff` DISABLE KEYS */;
/*!40000 ALTER TABLE `administration_staff` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `attachable_permission`
--

DROP TABLE IF EXISTS `attachable_permission`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `attachable_permission` (
  `attachable_permission_id` int(11) NOT NULL AUTO_INCREMENT,
  `item_name` varchar(64) NOT NULL,
  `user_type_id` int(11) NOT NULL,
  `name_ru` varchar(255) NOT NULL,
  `attachable_permission_type_id` int(11) NOT NULL DEFAULT 1,
  PRIMARY KEY (`attachable_permission_id`),
  KEY `item_name_1_idx` (`item_name`),
  KEY `user_type_id_2_idx` (`user_type_id`),
  CONSTRAINT `item_name_1` FOREIGN KEY (`item_name`) REFERENCES `auth_item` (`name`),
  CONSTRAINT `user_type_id_2` FOREIGN KEY (`user_type_id`) REFERENCES `user_type` (`user_type_id`)
) ENGINE=InnoDB AUTO_INCREMENT=26 DEFAULT CHARSET=utf8 COLLATE=utf8_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `attachable_permission`
--

LOCK TABLES `attachable_permission` WRITE;
/*!40000 ALTER TABLE `attachable_permission` DISABLE KEYS */;
INSERT INTO `attachable_permission` VALUES (5,'attachable.administration.god',4,'Полный доступ',1),(17,'attachable.administration.fond',4,'Аудиторный фонд',1),(19,'attachable.administration.groups',4,'Группы',1),(21,'scope.profile.view',1,'Просмотр данных: ФИО, email, группа, вид подготовки, форма обучения',2),(22,'attachable.administration.fond.readonly',3,'Аудиторный фонд (только чтение)',1),(23,'attachable.administration.groups.readonly',3,'Группы (только чтение)',1);
/*!40000 ALTER TABLE `attachable_permission` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `attachable_permission_type`
--

DROP TABLE IF EXISTS `attachable_permission_type`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `attachable_permission_type` (
  `attachable_permission_type_id` int(11) NOT NULL,
  `name` varchar(255) NOT NULL,
  PRIMARY KEY (`attachable_permission_type_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8 COLLATE=utf8_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `attachable_permission_type`
--

LOCK TABLES `attachable_permission_type` WRITE;
/*!40000 ALTER TABLE `attachable_permission_type` DISABLE KEYS */;
INSERT INTO `attachable_permission_type` VALUES (1,'Прикрепляемое разрешение'),(2,'Scope');
/*!40000 ALTER TABLE `attachable_permission_type` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `auth_assignment`
--

DROP TABLE IF EXISTS `auth_assignment`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `auth_assignment` (
  `item_name` varchar(64) NOT NULL,
  `user_id` varchar(64) NOT NULL,
  `created_at` int(11) DEFAULT NULL,
  PRIMARY KEY (`item_name`,`user_id`),
  KEY `user_id` (`user_id`),
  CONSTRAINT `auth_assignment_ibfk_1` FOREIGN KEY (`item_name`) REFERENCES `auth_item` (`name`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8 COLLATE=utf8_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `auth_assignment`
--

LOCK TABLES `auth_assignment` WRITE;
/*!40000 ALTER TABLE `auth_assignment` DISABLE KEYS */;
INSERT INTO `auth_assignment` VALUES ('god','1',1433780040);
/*!40000 ALTER TABLE `auth_assignment` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `auth_item`
--

DROP TABLE IF EXISTS `auth_item`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `auth_item` (
  `name` varchar(64) NOT NULL,
  `type` int(11) NOT NULL,
  `description` text DEFAULT NULL,
  `rule_name` varchar(64) DEFAULT NULL,
  `data` text DEFAULT NULL,
  `created_at` int(11) DEFAULT NULL,
  `updated_at` int(11) DEFAULT NULL,
  PRIMARY KEY (`name`),
  KEY `rule_name` (`rule_name`),
  KEY `type` (`type`),
  CONSTRAINT `auth_item_ibfk_1` FOREIGN KEY (`rule_name`) REFERENCES `auth_rule` (`name`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8 COLLATE=utf8_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `auth_item`
--

LOCK TABLES `auth_item` WRITE;
/*!40000 ALTER TABLE `auth_item` DISABLE KEYS */;
INSERT INTO `auth_item` VALUES ('/',2,NULL,NULL,NULL,1459385768,1459385768),('/*',2,NULL,NULL,NULL,1433779906,1433779906),('/account/*',2,NULL,NULL,NULL,1510709854,1510709854),('/admin',2,NULL,NULL,NULL,1433951225,1433951225),('/administration-staff/*',2,NULL,NULL,NULL,1488946768,1488946768),('/api-user/*',2,NULL,NULL,NULL,1459045936,1459045936),('/data/*',2,NULL,NULL,NULL,1433962705,1433962705),('/entrant/create-account',2,NULL,NULL,NULL,1510625529,1510625529),('/entrant/delete',2,NULL,NULL,NULL,1510625529,1510625529),('/entrant/restore',2,NULL,NULL,NULL,1510625529,1510625529),('/exam/create',2,NULL,NULL,NULL,1446600455,1446600455),('/exam/delete',2,NULL,NULL,NULL,1446601381,1446601381),('/exam/update',2,NULL,NULL,NULL,1446601395,1446601395),('/faculty-staff/*',2,NULL,NULL,NULL,1488946724,1488946724),('/faculty/*',2,NULL,NULL,NULL,1722078517,1722078517),('/fond/bell-schema-class-number-pivot/*',2,NULL,NULL,NULL,1722078517,1722078517),('/fond/bell-schema/*',2,NULL,NULL,NULL,1722078517,1722078517),('/fond/building/*',2,NULL,NULL,NULL,1722078517,1722078517),('/fond/campus/*',2,NULL,NULL,NULL,1722078517,1722078517),('/fond/equipment-type/*',2,NULL,NULL,NULL,1722078517,1722078517),('/fond/equipment/*',2,NULL,NULL,NULL,1722078517,1722078517),('/fond/room-capacity-type-pivot/*',2,NULL,NULL,NULL,1722078517,1722078517),('/fond/room-configuration/*',2,NULL,NULL,NULL,1722078517,1722078517),('/fond/room-equipment-pivot/*',2,NULL,NULL,NULL,1722078517,1722078517),('/fond/room-repair-request/*',2,NULL,NULL,NULL,1722078517,1722078517),('/fond/room-room-configuration-pivot/*',2,NULL,NULL,NULL,1722078517,1722078517),('/fond/room-system-repair-pivot/*',2,NULL,NULL,NULL,1722078517,1722078517),('/fond/room-unit-pivot/*',2,NULL,NULL,NULL,1722078517,1722078517),('/fond/room/*',2,NULL,NULL,NULL,1722078517,1722078517),('/fond/sector/*',2,NULL,NULL,NULL,1722078517,1722078517),('/group/*',2,NULL,NULL,NULL,1433962705,1433962705),('/groups/*',2,NULL,NULL,NULL,1722078517,1722078517),('/mail/*',2,NULL,NULL,NULL,1441747240,1441747240),('/mail/index',2,NULL,NULL,NULL,1446568994,1446568994),('/oauth/default/authorize',2,NULL,NULL,NULL,1722078518,1722078518),('/oauth/default/revoke',2,NULL,NULL,NULL,1722078518,1722078518),('/oauth/default/token',2,NULL,NULL,NULL,1722078518,1722078518),('/oauth/default/userinfo',2,NULL,NULL,NULL,1722078518,1722078518),('/rbac/*',2,NULL,NULL,NULL,1433962922,1433962922),('/room-ownership-pivot/*',2,NULL,NULL,NULL,1487037467,1487037467),('/room-request/change-status',2,NULL,NULL,NULL,1518620795,1518620795),('/room-request/create',2,NULL,NULL,NULL,1518620738,1518620738),('/room-request/index',2,NULL,NULL,NULL,1518620905,1518620905),('/room-request/view',2,NULL,NULL,NULL,1518620905,1518620905),('/room-room-type-pivot/*',2,NULL,NULL,NULL,1487037438,1487037438),('/sector/*',2,NULL,NULL,NULL,1433962705,1433962705),('/site/*',2,NULL,NULL,NULL,1510709590,1510709590),('/site/error',2,NULL,NULL,NULL,1510705203,1510705203),('/site/index',2,NULL,NULL,NULL,1433952181,1433952181),('/site/logout',2,NULL,NULL,NULL,1433962729,1433962729),('/site/offline',2,NULL,NULL,NULL,1722078518,1722078518),('/staff/*',2,NULL,NULL,NULL,1434412567,1434412567),('/statistics/*',2,NULL,NULL,NULL,1433962716,1433962716),('/statistics/laboriousness',2,NULL,NULL,NULL,1448285304,1448285304),('/subject-name-classifier/*',2,NULL,NULL,NULL,1496904651,1496904651),('/subject/*',2,NULL,NULL,NULL,1487039132,1487039132),('/timetable/*',2,NULL,NULL,NULL,1487037090,1487037090),('/user-account/account-management/*',2,NULL,NULL,NULL,1722078518,1722078518),('/user-account/users-permissions/*',2,NULL,NULL,NULL,1722078518,1722078518),('/v1/administration/administration-staff/*',2,NULL,NULL,NULL,1722078517,1722078517),('/v1/administration/faculty-staff/*',2,NULL,NULL,NULL,1722078517,1722078517),('/v1/auth/*',2,NULL,NULL,NULL,1723493067,1723493067),('/v1/building/bell-schema-class-number-pivot/*',2,NULL,NULL,NULL,1722078517,1722078517),('/v1/building/bell-schema/*',2,NULL,NULL,NULL,1722078517,1722078517),('/v1/building/building/*',2,NULL,NULL,NULL,1722078517,1722078517),('/v1/building/sector/*',2,NULL,NULL,NULL,1722078517,1722078517),('/v1/campus/campus/*',2,NULL,NULL,NULL,1722078517,1722078517),('/v1/equipment-type/*',2,NULL,NULL,NULL,1722078517,1722078517),('/v1/equipment/*',2,NULL,NULL,NULL,1722078517,1722078517),('/v1/faculty/faculty-staff/*',2,NULL,NULL,NULL,1488946724,1488946724),('/v1/faculty/faculty/*',2,NULL,NULL,NULL,1722078517,1722078517),('/v1/fond/room/*',2,NULL,NULL,NULL,1722078517,1722078517),('/v1/group/group',2,NULL,NULL,NULL,1722078517,1722078517),('/v1/group/subgroup',2,NULL,NULL,NULL,1722078517,1722078517),('account.management',2,'Управление аккаунтом пользователя',NULL,NULL,1722078518,1722078518),('api_timetable',1,'Доступ к API расписаний',NULL,NULL,1459330668,1459330668),('assignments.view',2,'Просмотр прав доступа',NULL,NULL,1722078517,1722078517),('attachable.administration.fond',2,'Полный доступ к аудиторному фонду',NULL,NULL,1722078517,1722078517),('attachable.administration.fond.readonly',2,'Доступ к аудиторному фонду (только чтение)',NULL,NULL,1722078517,1722078517),('attachable.administration.god',2,'Максимально возможные права в системе',NULL,NULL,1507347340,1511400848),('attachable.administration.groups',2,'Полный доступ к разделу групп',NULL,NULL,1722078517,1722078517),('attachable.administration.groups.readonly',2,'Доступ к группам (только чтение)',NULL,NULL,1722078517,1722078517),('attachable.administration.room-supervisor',2,'Администратор поточных аудиторий',NULL,NULL,1518620856,1518620856),('attachable.faculty.fond',2,'Редактирование аудиторного фонда',NULL,NULL,1722078517,1722078517),('attachable.faculty.fond.readonly',2,'Аудиторный фонд(чтение)',NULL,NULL,1511401705,1511401705),('attachable.faculty.groups',2,'Редактирование групп',NULL,NULL,1722078517,1722078517),('attachable.faculty.mfk',2,'Разрешение для ответственных за МФК',NULL,NULL,1488808209,1511400908),('attachable.faculty.room.supervisor',2,'Администратор аудиторного фонда',NULL,NULL,1518620979,1518620979),('attachable.translation.expert',2,'Возможность выступать в роли эксперта по переводам',NULL,NULL,1511401705,1511401705),('backend.access',2,'Вход в административную панель',NULL,NULL,1433945299,1510705307),('data.edit',2,'Импорт и экспорт данных',NULL,NULL,1433949492,1510702742),('edit_fond_and_timetables',2,'Глобальное разрешение на аудиторный фонд и расписания',NULL,NULL,1487036892,1487037971),('educational-process.edit',2,'Редактирование образовательного процесса',NULL,NULL,1722078518,1722078518),('educational-process.edit.own-faculty',2,'Редактирование образовательного процесса своего факультета','isFacultyMemberRule',NULL,1722078518,1722078518),('faculty',1,'Роль для сотрудников факультетов',NULL,NULL,1434408943,1434408943),('faculty.access',2,'Доступ к списку факультетов',NULL,NULL,1722078517,1722078517),('faculty.create',2,'создание факультетов',NULL,NULL,1722078517,1722078517),('faculty.edit',2,'Редактирование факультетов',NULL,NULL,1722078517,1722078517),('faculty.edit.own-faculty',2,'Изменение полей своего факультета','isFacultyMemberRule',NULL,1722078517,1722078517),('fond.access',2,'Доступ к аудиторному фонду',NULL,NULL,1722078517,1722078517),('fond.building.edit',2,'Редактирование корпусов',NULL,NULL,1722078517,1722078517),('fond.campus.edit',2,'Редактирование корпусов',NULL,NULL,1722078517,1722078517),('fond.configuration.edit',2,'Редактирование конфигураций помещений',NULL,NULL,1722078517,1722078517),('fond.equipment.edit',2,'Редактирование классификатора оборудования аудиторного фонда',NULL,NULL,1477690825,1510707700),('fond.request.create',2,'Создание заявок на аудитории',NULL,NULL,1518620696,1518620696),('fond.request.status.edit',2,'Утверждение и отклонение заявок на аудитории',NULL,NULL,1518620777,1518620777),('fond.request.view',2,'Просмотр запросов на аудитории',NULL,NULL,1518620900,1518620900),('fond.room.create',2,'Создание помещений',NULL,NULL,1722078517,1722078517),('fond.room.edit',2,'Редактирование помещений',NULL,NULL,1722078517,1722078517),('fond.room.edit.own-faculty',2,'Редактирование помещений своего факультета','isFacultyMemberRule',NULL,1722078517,1722078517),('fond.room.edit.owners',2,'Редактирование владельцев помещений',NULL,NULL,1722078517,1722078517),('fond.room.edit.utilizers',2,'Редактирование пользователей помещений',NULL,NULL,1722078517,1722078517),('fond.room.edit.utilizers.own-faculty',2,'Редактирование владельцев помещений своего факультета','isFacultyMemberRule',NULL,1722078517,1722078517),('fond.room.repair-request.edit-status',2,'Изменение статусов заявок',NULL,NULL,1722078517,1722078517),('god',1,'Суперпользователь, который может делать и смотреть все',NULL,NULL,1433779971,1434332945),('groups.access',2,'Доступ в раздел групп',NULL,NULL,1722078517,1722078517),('groups.edit',2,'Редактирование групп',NULL,NULL,1722078517,1722078517),('groups.edit.own-faculty',2,'Редактирование групп своего факультета','isFacultyMemberRule',NULL,1722078517,1722078517),('permission_faculty',2,'Разрешения для факультетов',NULL,NULL,1433784965,1433784965),('permission_god',2,'Разрешения бога',NULL,NULL,1433779871,1433779992),('permission_registered',2,'Разрешение для зарегистрированных пользователей',NULL,NULL,1722078518,1722078518),('permission_uapioup',2,'Разрешения для УАП и ОУП',NULL,NULL,1433785004,1433785004),('permission_unregistered',2,'Разрешения для незарегистрированного пользователя','appScopeRule','a:1:{s:6:\"appIds\";a:1:{i:0;s:12:\"app-frontend\";}}',1459385794,1512598309),('rbac.edit',2,'Полный доступ к RBAC',NULL,NULL,1433949317,1510625747),('rbac.login-as-another-user',2,'Возможность входить под другими пользователями',NULL,NULL,1518615574,1518615694),('scope.aspirant',2,'Работа с аспирантами','oAuthScopeRule',NULL,1722078518,1722078518),('scope.profile.view',2,'Просмотр профиля с помощью авторизованных приложений','oAuthScopeRule',NULL,1722078518,1722078518),('subject-name.edit',2,'Полный доступ к классификатору предметов',NULL,NULL,1496904693,1510705454),('uapioup',1,'Роль для сотрудников УАП и ОУП',NULL,NULL,1433784726,1434332968),('unregistered_user',1,'Роль по умолчанию',NULL,NULL,1459385701,1459385701),('user.account.edit',2,'Редактирование аккаунта',NULL,NULL,1722078518,1722078518),('user.account.edit.own',2,'Редактирование своего аккаунта',NULL,NULL,1722078518,1722078518),('user.administration.edit',2,'Создание и редактирование сотрудников ректората',NULL,NULL,1512263386,1512263386),('user.api.edit',2,'Редактирование пользователей API',NULL,NULL,1459045911,1510706981),('user.staff.edit',2,'Создание и редактирование сотрудников факультетов',NULL,NULL,1434412512,1512263417);
/*!40000 ALTER TABLE `auth_item` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `auth_item_child`
--

DROP TABLE IF EXISTS `auth_item_child`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `auth_item_child` (
  `parent` varchar(64) NOT NULL,
  `child` varchar(64) NOT NULL,
  PRIMARY KEY (`parent`,`child`),
  KEY `child` (`child`),
  CONSTRAINT `auth_item_child_ibfk_1` FOREIGN KEY (`parent`) REFERENCES `auth_item` (`name`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `auth_item_child_ibfk_2` FOREIGN KEY (`child`) REFERENCES `auth_item` (`name`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8 COLLATE=utf8_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `auth_item_child`
--

LOCK TABLES `auth_item_child` WRITE;
/*!40000 ALTER TABLE `auth_item_child` DISABLE KEYS */;
INSERT INTO `auth_item_child` VALUES ('account.management','/user-account/account-management/*'),('assignments.view','/user-account/users-permissions/*'),('attachable.administration.fond','fond.access'),('attachable.administration.fond','fond.building.edit'),('attachable.administration.fond','fond.campus.edit'),('attachable.administration.fond','fond.configuration.edit'),('attachable.administration.fond','fond.equipment.edit'),('attachable.administration.fond','fond.room.create'),('attachable.administration.fond','fond.room.edit'),('attachable.administration.fond','fond.room.edit.owners'),('attachable.administration.fond','fond.room.edit.utilizers'),('attachable.administration.fond','fond.room.repair-request.edit-status'),('attachable.administration.fond.readonly','fond.access'),('attachable.administration.god','attachable.administration.fond'),('attachable.administration.god','attachable.administration.groups'),('attachable.administration.god','backend.access'),('attachable.administration.god','data.edit'),('attachable.administration.god','educational-process.edit'),('attachable.administration.god','faculty.access'),('attachable.administration.god','faculty.create'),('attachable.administration.god','faculty.edit'),('attachable.administration.god','fond.equipment.edit'),('attachable.administration.god','rbac.login-as-another-user'),('attachable.administration.god','user.administration.edit'),('attachable.administration.god','user.staff.edit'),('attachable.administration.groups','groups.access'),('attachable.administration.groups','groups.edit'),('attachable.administration.groups.readonly','groups.access'),('attachable.administration.room-supervisor','fond.request.view'),('attachable.faculty.fond','fond.access'),('attachable.faculty.fond','fond.room.create'),('attachable.faculty.fond','fond.room.edit.own-faculty'),('attachable.faculty.fond','fond.room.edit.utilizers.own-faculty'),('attachable.faculty.fond.readonly','fond.access'),('attachable.faculty.groups','groups.access'),('attachable.faculty.groups','groups.edit.own-faculty'),('attachable.faculty.room.supervisor','fond.request.create'),('attachable.faculty.room.supervisor','fond.request.view'),('backend.access','/site/error'),('backend.access','/site/index'),('backend.access','/site/logout'),('backend.access','/site/offline'),('data.edit','/data/*'),('edit_fond_and_timetables','/fond/bell-schema-class-number-pivot/*'),('edit_fond_and_timetables','/fond/bell-schema/*'),('edit_fond_and_timetables','/fond/building/*'),('edit_fond_and_timetables','/fond/campus/*'),('edit_fond_and_timetables','/fond/equipment-type/*'),('edit_fond_and_timetables','/fond/equipment/*'),('edit_fond_and_timetables','/fond/room-configuration/*'),('edit_fond_and_timetables','/fond/room-equipment-pivot/*'),('edit_fond_and_timetables','/fond/room-room-configuration-pivot/*'),('edit_fond_and_timetables','/fond/room/*'),('edit_fond_and_timetables','/fond/sector/*'),('edit_fond_and_timetables','/group/*'),('edit_fond_and_timetables','/room-ownership-pivot/*'),('edit_fond_and_timetables','/room-room-type-pivot/*'),('edit_fond_and_timetables','/subject/*'),('edit_fond_and_timetables','/timetable/*'),('educational-process.edit.own-faculty','educational-process.edit'),('faculty','permission_faculty'),('faculty.access','/faculty/*'),('faculty.access','/v1/faculty/faculty-staff/*'),('faculty.access','/v1/faculty/faculty/*'),('faculty.edit.own-faculty','faculty.edit'),('fond.access','/fond/bell-schema-class-number-pivot/*'),('fond.access','/fond/bell-schema/*'),('fond.access','/fond/building/*'),('fond.access','/fond/campus/*'),('fond.access','/fond/equipment-type/*'),('fond.access','/fond/equipment/*'),('fond.access','/fond/room-capacity-type-pivot/*'),('fond.access','/fond/room-configuration/*'),('fond.access','/fond/room-equipment-pivot/*'),('fond.access','/fond/room-repair-request/*'),('fond.access','/fond/room-room-configuration-pivot/*'),('fond.access','/fond/room-system-repair-pivot/*'),('fond.access','/fond/room-unit-pivot/*'),('fond.access','/fond/room/*'),('fond.access','/fond/sector/*'),('fond.access','/sector/*'),('fond.access','/v1/building/bell-schema-class-number-pivot/*'),('fond.access','/v1/building/bell-schema/*'),('fond.access','/v1/building/building/*'),('fond.access','/v1/building/sector/*'),('fond.access','/v1/campus/campus/*'),('fond.access','/v1/equipment-type/*'),('fond.access','/v1/equipment/*'),('fond.access','/v1/fond/room/*'),('fond.request.create','/room-request/create'),('fond.request.status.edit','/room-request/change-status'),('fond.request.view','/room-request/index'),('fond.request.view','/room-request/view'),('fond.room.edit.own-faculty','fond.room.edit'),('fond.room.edit.utilizers.own-faculty','fond.room.edit.utilizers'),('god','permission_god'),('groups.access','/groups/*'),('groups.access','/v1/group/group'),('groups.access','/v1/group/subgroup'),('groups.edit.own-faculty','groups.edit'),('permission_faculty','backend.access'),('permission_faculty','permission_registered'),('permission_god','/*'),('permission_god','attachable.administration.god'),('permission_god','attachable.faculty.mfk'),('permission_god','attachable.translation.expert'),('permission_god','backend.access'),('permission_god','educational-process.edit'),('permission_god','permission_faculty'),('permission_god','permission_registered'),('permission_god','permission_uapioup'),('permission_god','rbac.edit'),('permission_god','rbac.login-as-another-user'),('permission_god','user.api.edit'),('permission_registered','/oauth/default/authorize'),('permission_registered','scope.profile.view'),('permission_registered','user.account.edit.own'),('permission_uapioup','backend.access'),('permission_uapioup','permission_registered'),('permission_unregistered','/'),('permission_unregistered','/account/*'),('permission_unregistered','/oauth/default/revoke'),('permission_unregistered','/oauth/default/token'),('permission_unregistered','/oauth/default/userinfo'),('permission_unregistered','/site/*'),('permission_unregistered','/v1/auth/*'),('rbac.edit','/rbac/*'),('uapioup','permission_uapioup'),('unregistered_user','permission_unregistered'),('user.account.edit','account.management'),('user.account.edit','assignments.view'),('user.account.edit.own','user.account.edit'),('user.administration.edit','/administration-staff/*'),('user.administration.edit','/v1/administration/administration-staff/*'),('user.api.edit','/api-user/*'),('user.staff.edit','/faculty-staff/*'),('user.staff.edit','/v1/administration/faculty-staff/*');
/*!40000 ALTER TABLE `auth_item_child` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `auth_rule`
--

DROP TABLE IF EXISTS `auth_rule`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `auth_rule` (
  `name` varchar(64) NOT NULL,
  `data` text DEFAULT NULL,
  `created_at` int(11) DEFAULT NULL,
  `updated_at` int(11) DEFAULT NULL,
  PRIMARY KEY (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8 COLLATE=utf8_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `auth_rule`
--

LOCK TABLES `auth_rule` WRITE;
/*!40000 ALTER TABLE `auth_rule` DISABLE KEYS */;
INSERT INTO `auth_rule` VALUES ('appScopeRule','O:24:\"common\\rbac\\AppScopeRule\":3:{s:4:\"name\";s:12:\"appScopeRule\";s:9:\"createdAt\";i:1512597880;s:9:\"updatedAt\";i:1512597880;}',1512597880,1512597880),('isFacultyMemberRule','O:31:\"common\\rbac\\IsFacultyMemberRule\":3:{s:4:\"name\";s:19:\"isFacultyMemberRule\";s:9:\"createdAt\";i:1461797102;s:9:\"updatedAt\";i:1461797102;}',1461797102,1461797102),('oAuthScopeRule','O:26:\"common\\rbac\\OAuthScopeRule\":3:{s:4:\"name\";s:14:\"oAuthScopeRule\";s:9:\"createdAt\";i:1722078518;s:9:\"updatedAt\";i:1722078518;}',1722078518,1722078518),('statusScopeRule','O:27:\"common\\rbac\\StatusScopeRule\":3:{s:4:\"name\";s:15:\"statusScopeRule\";s:9:\"createdAt\";i:1511635510;s:9:\"updatedAt\";i:1511635510;}',1511635510,1511635510);
/*!40000 ALTER TABLE `auth_rule` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `bell_schema`
--

DROP TABLE IF EXISTS `bell_schema`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `bell_schema` (
  `bell_schema_id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `description` varchar(255) DEFAULT NULL,
  `is_deleted` tinyint(1) NOT NULL DEFAULT 0,
  `building_id` int(10) unsigned NOT NULL,
  PRIMARY KEY (`bell_schema_id`),
  KEY `bell_schema_fk_1_idx` (`building_id`),
  CONSTRAINT `bell_schema_fk_1` FOREIGN KEY (`building_id`) REFERENCES `building` (`building_id`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8 COLLATE=utf8_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `bell_schema`
--

LOCK TABLES `bell_schema` WRITE;
/*!40000 ALTER TABLE `bell_schema` DISABLE KEYS */;
/*!40000 ALTER TABLE `bell_schema` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `bell_schema_class_number_pivot`
--

DROP TABLE IF EXISTS `bell_schema_class_number_pivot`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `bell_schema_class_number_pivot` (
  `bell_schema_class_number_pivot_id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `bell_schema_id` int(10) unsigned NOT NULL,
  `class_number_id` int(11) NOT NULL,
  `start_time` time NOT NULL,
  `end_time` time NOT NULL,
  `is_deleted` tinyint(1) NOT NULL DEFAULT 0,
  PRIMARY KEY (`bell_schema_class_number_pivot_id`),
  KEY `bell_schema_id_1_idx` (`bell_schema_id`),
  KEY `class_number_id_1_idx` (`class_number_id`),
  CONSTRAINT `bell_schema_id_1` FOREIGN KEY (`bell_schema_id`) REFERENCES `bell_schema` (`bell_schema_id`),
  CONSTRAINT `class_number_id_1` FOREIGN KEY (`class_number_id`) REFERENCES `class_number` (`class_number_id`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8 COLLATE=utf8_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `bell_schema_class_number_pivot`
--

LOCK TABLES `bell_schema_class_number_pivot` WRITE;
/*!40000 ALTER TABLE `bell_schema_class_number_pivot` DISABLE KEYS */;
/*!40000 ALTER TABLE `bell_schema_class_number_pivot` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `building`
--

DROP TABLE IF EXISTS `building`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `building` (
  `building_id` int(10) unsigned NOT NULL AUTO_INCREMENT COMMENT 'Здание',
  `campus_id` int(11) NOT NULL COMMENT 'Кампу',
  `address` varchar(255) DEFAULT NULL COMMENT 'Адрес',
  `name` varchar(255) DEFAULT NULL COMMENT 'Полное наименование корпуса',
  `name_short` varchar(30) DEFAULT NULL COMMENT 'Сокращенное наименование корпуса',
  `description` varchar(255) DEFAULT NULL COMMENT 'Описание',
  `building_owner_type_id` int(11) DEFAULT NULL COMMENT 'Принадлежность корпуса',
  `elevators` varchar(255) DEFAULT NULL COMMENT 'Описание лифтов',
  `has_elevators` tinyint(1) NOT NULL DEFAULT 0 COMMENT 'Наличие лифтов',
  `has_rampant` tinyint(1) NOT NULL DEFAULT 0 COMMENT 'Наличие пандуса',
  `is_deleted` tinyint(1) NOT NULL DEFAULT 0,
  `created_at` int(11) DEFAULT NULL,
  `updated_at` int(11) DEFAULT NULL,
  PRIMARY KEY (`building_id`),
  KEY `building_fk_1_idx` (`building_owner_type_id`),
  KEY `building_fk_2_idx` (`campus_id`),
  CONSTRAINT `building_fk_1` FOREIGN KEY (`building_owner_type_id`) REFERENCES `building_owner_type` (`building_owner_type_id`),
  CONSTRAINT `building_fk_2` FOREIGN KEY (`campus_id`) REFERENCES `campus` (`campus_id`)
) ENGINE=InnoDB AUTO_INCREMENT=26 DEFAULT CHARSET=utf8 COLLATE=utf8_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `building`
--

LOCK TABLES `building` WRITE;
/*!40000 ALTER TABLE `building` DISABLE KEYS */;
INSERT INTO `building` VALUES (1,1,'Россия, 119991, г. Москва, ул. Ленинские Горы, д. 1','Главное здание','ГЗ','',1,'',1,0,0,NULL,1537881820),(2,1,'','Шуваловский','Шув','',1,'',1,1,0,1579509594,1579681466),(3,1,'Россия, 119991, г. Москва, ул. Ленинские Горы, 1 строение 51\r\n','1-ый учебный корпус','1-й гум','',1,'',1,0,0,1579510048,1579510149),(4,2,'Моховая,9','здание факультета журналистики','Журфак','',1,'',0,0,0,1579514295,1579514300),(5,2,'Моховая д.11, строение 9','здание факультета психологии','Психол11-9','',1,'',0,0,0,1579514387,1579515627),(6,2,'Моховая, 11','здание ИСАА','ИСАА','',1,'',0,0,0,1579514432,1579514432),(7,1,'Россия, 119991, г. Москва, ул. Ленинские Горы, 1 строение 52\r\n','2-й учебный корпус','2-й уч','',1,'',0,0,0,1579514632,1580206178),(8,2,'Большая Никитская, 3 строение 1','дом Якоби','Якоби','',1,'',0,0,0,1579514764,1579514764),(9,1,'Россия, 119991, г. Москва, ул. Ленинские Горы, 1 строение 61\r\n','строение 61','61','',1,'',0,0,0,1579514828,1579514828),(10,2,'Моховая 11 стр,1','здание психологии 11-1','психол11-1','',1,'',0,0,0,1579515737,1579515740),(11,2,'Б.Никитская,2','психологии Никит_2','психол_Никит_2','',1,'',0,0,0,1579515814,1579515852),(12,1,'','здание физического факультета','физфак','',1,'',1,0,0,1579529228,1579529634),(13,1,'строение 73','Лабораторный корпус Б','Лаб_Б','',1,'',0,0,0,1579531459,1579531459),(14,1,'','здание химического факультета','химфак','',1,'',0,0,0,1579594899,1579602011),(15,1,'','биолого-почвенный корпус','б-п','',1,'',0,0,0,1579595875,1580383362),(16,1,'','корпус социологического факультета','соц','',1,'',0,0,0,1579596092,1579596128),(17,1,'','корпус экономического факультета','эконом','',1,'',1,0,0,1579602067,1579602067),(18,1,'Ломоносовский проспект. д 27, корп.1','Ломоносовский корпус','Ломон','',1,'',1,0,0,1579681576,1579682383),(19,1,'Ломоносовский проспект. д 27, корп.10','МНОЦ МГУ','МНОЦ','',1,'',1,1,0,1579681692,1580199335),(20,1,'','Оранжерейный корпус','Оранж','',1,'',0,0,0,1579681865,1579681865),(21,1,'','Лаборатория искусственного климата','ЛИК','',1,'',0,0,0,1579681965,1579681965),(22,1,'Ленинские горы, дом 1, строение 13','4-й учебный корпус АБ','4-й учебный корпус АБ','',1,'',1,1,0,1579683179,1580198977),(23,1,'строение','Лабораторный корпус А','Лабораторный корпус А','',1,'',0,0,0,1580198896,1580198896),(24,1,'Ленинские горы, дом 1, строение 13 А','4-й учебный корпус В','4-й учебный корпус В','',1,'',0,0,0,1580199072,1580199149),(25,1,'СТРОЕНИЕ 44','ВШБ-2','ВШБ-2','',1,'',0,0,0,1580383525,1580383525);
/*!40000 ALTER TABLE `building` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `building_owner_type`
--

DROP TABLE IF EXISTS `building_owner_type`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `building_owner_type` (
  `building_owner_type_id` int(11) NOT NULL,
  `name` varchar(255) NOT NULL,
  PRIMARY KEY (`building_owner_type_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8 COLLATE=utf8_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `building_owner_type`
--

LOCK TABLES `building_owner_type` WRITE;
/*!40000 ALTER TABLE `building_owner_type` DISABLE KEYS */;
INSERT INTO `building_owner_type` VALUES (1,'МГУ');
/*!40000 ALTER TABLE `building_owner_type` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `campus`
--

DROP TABLE IF EXISTS `campus`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `campus` (
  `campus_id` int(11) NOT NULL AUTO_INCREMENT COMMENT 'Кампус',
  `name` varchar(255) NOT NULL COMMENT 'Название',
  `name_short` varchar(20) DEFAULT NULL COMMENT 'Сокращенное название',
  `timezone_id` int(11) NOT NULL COMMENT 'Временная зона',
  `city` varchar(100) DEFAULT NULL COMMENT 'Город',
  `country` varchar(100) DEFAULT NULL COMMENT 'Страна',
  `is_deleted` tinyint(1) NOT NULL DEFAULT 0,
  PRIMARY KEY (`campus_id`),
  KEY `campus_fk_1_idx` (`timezone_id`),
  CONSTRAINT `campus_fk_1` FOREIGN KEY (`timezone_id`) REFERENCES `timezone` (`timezone_id`)
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8 COLLATE=utf8_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `campus`
--

LOCK TABLES `campus` WRITE;
/*!40000 ALTER TABLE `campus` DISABLE KEYS */;
INSERT INTO `campus` VALUES (1,'Воробьевы горы','ВГ',69,'Москва','Россия',0),(2,'Моховая','Моховая',69,'Москва','Россия',0);
/*!40000 ALTER TABLE `campus` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `capacity_type`
--

DROP TABLE IF EXISTS `capacity_type`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `capacity_type` (
  `capacity_type_id` int(11) NOT NULL,
  `name` varchar(255) DEFAULT NULL,
  `name_short` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`capacity_type_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8 COLLATE=utf8_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `capacity_type`
--

LOCK TABLES `capacity_type` WRITE;
/*!40000 ALTER TABLE `capacity_type` DISABLE KEYS */;
INSERT INTO `capacity_type` VALUES (1,'Лекционная','лек.'),(2,'Семинарская','сем.'),(3,'Лаборатория','лаб.'),(4,'Компьютерный класс','комп.'),(5,'Спортзал','спортзал'),(6,'Плавательный бассейн','бассейн'),(7,'Аудитория с особым доступом','особ.'),(8,'Зал заседаний','зз.'),(9,'Медиатека','медиа.'),(10,'Фотостудия','фото.'),(11,'Телестудия','теле.'),(12,'Радиостудия','радио.'),(13,'Библиотека','библио.'),(14,'Читальный зал','ч.з.'),(15,'Кафедральная','каф.'),(16,'Учебная часть','у.ч.'),(17,'Кабинет зам. декана','к.з.д.'),(18,'Практикум','практ.'),(19,'Складское помещение','склад'),(20,'Студсовет','студсов.'),(21,'Преподавательская','преп.'),(22,'Типография','типогр.'),(23,'Учебно-производственная лаборатория','у-п.л.'),(24,'Лингафонный кабинет','линг.');
/*!40000 ALTER TABLE `capacity_type` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `class_number`
--

DROP TABLE IF EXISTS `class_number`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `class_number` (
  `class_number_id` int(11) NOT NULL,
  `name` varchar(255) NOT NULL,
  PRIMARY KEY (`class_number_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8 COLLATE=utf8_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `class_number`
--

LOCK TABLES `class_number` WRITE;
/*!40000 ALTER TABLE `class_number` DISABLE KEYS */;
INSERT INTO `class_number` VALUES (0,'0 пара'),(1,'1 пара'),(2,'2 пара'),(3,'3 пара'),(4,'4 пара'),(5,'5 пара'),(6,'6 пара'),(7,'7 пара'),(8,'8 пара'),(9,'9 пара'),(10,'10 пара');
/*!40000 ALTER TABLE `class_number` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `education_form`
--

DROP TABLE IF EXISTS `education_form`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `education_form` (
  `education_form_id` int(11) NOT NULL COMMENT 'Код формы обучения',
  `name` varchar(255) DEFAULT NULL COMMENT 'Название формы обучения',
  PRIMARY KEY (`education_form_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8 COLLATE=utf8_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `education_form`
--

LOCK TABLES `education_form` WRITE;
/*!40000 ALTER TABLE `education_form` DISABLE KEYS */;
INSERT INTO `education_form` VALUES (1,'очная'),(2,'очно-заочная'),(3,'заочная'),(4,'экстернат'),(5,'ординатор'),(6,'докторант');
/*!40000 ALTER TABLE `education_form` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `education_type`
--

DROP TABLE IF EXISTS `education_type`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `education_type` (
  `education_type_id` int(11) NOT NULL COMMENT 'Код вида подготовки',
  `name` varchar(255) NOT NULL COMMENT 'Название вида подготовки',
  PRIMARY KEY (`education_type_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8 COLLATE=utf8_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `education_type`
--

LOCK TABLES `education_type` WRITE;
/*!40000 ALTER TABLE `education_type` DISABLE KEYS */;
INSERT INTO `education_type` VALUES (1,'специалист'),(2,'бакалавр'),(3,'магистр'),(4,'второе высшее образование'),(5,'подготовительное отделение'),(7,'аспирантура'),(8,'докторантура'),(9,'ординатура'),(10,'стажировка'),(11,'интернатура'),(13,'дополнительное профессиональное образование'),(14,'повышение квалификации'),(15,'довузовское образование');
/*!40000 ALTER TABLE `education_type` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `equipment`
--

DROP TABLE IF EXISTS `equipment`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `equipment` (
  `equipment_id` int(10) unsigned NOT NULL AUTO_INCREMENT COMMENT 'Оборудование',
  `equipment_type_id` int(10) unsigned NOT NULL COMMENT 'Тип оборудования',
  `name` varchar(255) NOT NULL COMMENT 'Название',
  `name_short` varchar(255) DEFAULT NULL COMMENT 'Сокращенное название',
  `is_deleted` tinyint(1) NOT NULL DEFAULT 0,
  `is_searchable` tinyint(1) NOT NULL DEFAULT 0,
  PRIMARY KEY (`equipment_id`),
  KEY `equipment_fk_1_idx` (`equipment_type_id`),
  CONSTRAINT `equipment_fk_1` FOREIGN KEY (`equipment_type_id`) REFERENCES `equipment_type` (`equipment_type_id`)
) ENGINE=InnoDB AUTO_INCREMENT=16 DEFAULT CHARSET=utf8 COLLATE=utf8_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `equipment`
--

LOCK TABLES `equipment` WRITE;
/*!40000 ALTER TABLE `equipment` DISABLE KEYS */;
INSERT INTO `equipment` VALUES (1,1,'Проектор ламповый',NULL,0,0),(2,1,'Проектор лазерный',NULL,1,0),(3,1,'Экран светодиодный',NULL,0,0),(4,1,'LCD панель',NULL,0,0),(5,1,'LCD панель составная',NULL,0,0),(6,2,'Колонки',NULL,0,0),(7,2,'Микрофон проводной',NULL,0,0),(8,2,'Микрофон беспроводной',NULL,0,0),(9,2,'Домашний кинотеатр',NULL,0,0),(10,3,'Экран с обратной связью',NULL,0,0),(11,4,'Камера',NULL,0,0),(12,5,'Шторы/жалюзи с полным затемнением',NULL,0,0),(13,5,'Шторы/жалюзи с полным затемнением, с электроприводом',NULL,0,0),(14,6,'Кафедра',NULL,0,0);
/*!40000 ALTER TABLE `equipment` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `equipment_status`
--

DROP TABLE IF EXISTS `equipment_status`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `equipment_status` (
  `equipment_status_id` int(11) NOT NULL COMMENT 'Статус оборудования',
  `name` varchar(255) NOT NULL COMMENT 'Название',
  PRIMARY KEY (`equipment_status_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8 COLLATE=utf8_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `equipment_status`
--

LOCK TABLES `equipment_status` WRITE;
/*!40000 ALTER TABLE `equipment_status` DISABLE KEYS */;
INSERT INTO `equipment_status` VALUES (1,'Ремонт не нужен'),(2,'Нужен мелкий ремонт'),(3,'Нужен ремонт'),(4,'Нужна замена');
/*!40000 ALTER TABLE `equipment_status` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `equipment_type`
--

DROP TABLE IF EXISTS `equipment_type`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `equipment_type` (
  `equipment_type_id` int(10) unsigned NOT NULL AUTO_INCREMENT COMMENT 'Тип оборудования',
  `name` varchar(255) NOT NULL COMMENT 'Название',
  `is_deleted` tinyint(1) NOT NULL DEFAULT 0,
  PRIMARY KEY (`equipment_type_id`)
) ENGINE=InnoDB AUTO_INCREMENT=9 DEFAULT CHARSET=utf8 COLLATE=utf8_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `equipment_type`
--

LOCK TABLES `equipment_type` WRITE;
/*!40000 ALTER TABLE `equipment_type` DISABLE KEYS */;
INSERT INTO `equipment_type` VALUES (1,'Проекционное',0),(2,'Звуковое',0),(3,'Интерактивное',0),(4,'Видеоконференцсвязь',0),(5,'Затемнение',0),(6,'Мебель',0);
/*!40000 ALTER TABLE `equipment_type` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `faculty_staff`
--

DROP TABLE IF EXISTS `faculty_staff`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `faculty_staff` (
  `faculty_staff_id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `first_name` varchar(40) NOT NULL,
  `middle_name` varchar(40) DEFAULT NULL,
  `last_name` varchar(40) NOT NULL,
  `is_deleted` tinyint(1) NOT NULL DEFAULT 0,
  `created_at` int(11) DEFAULT NULL,
  `updated_at` int(11) DEFAULT NULL,
  `msu_faculty_id` int(11) DEFAULT NULL,
  `ais_nagruzka_user_id` int(11) DEFAULT NULL,
  `email` varchar(255) DEFAULT NULL,
  `ais_pednagruzka_user_level` int(11) DEFAULT NULL,
  `uid` varchar(6) DEFAULT NULL,
  PRIMARY KEY (`faculty_staff_id`),
  KEY `msu_faculty_id_12_idx` (`msu_faculty_id`),
  CONSTRAINT `msu_faculty_id_12` FOREIGN KEY (`msu_faculty_id`) REFERENCES `msu_faculty` (`msu_faculty_id`)
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8 COLLATE=utf8_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `faculty_staff`
--

LOCK TABLES `faculty_staff` WRITE;
/*!40000 ALTER TABLE `faculty_staff` DISABLE KEYS */;
/*!40000 ALTER TABLE `faculty_staff` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `gender`
--

DROP TABLE IF EXISTS `gender`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `gender` (
  `gender_id` int(11) NOT NULL,
  `name` varchar(40) NOT NULL,
  `abbreviation` varchar(10) NOT NULL,
  PRIMARY KEY (`gender_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8 COLLATE=utf8_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `gender`
--

LOCK TABLES `gender` WRITE;
/*!40000 ALTER TABLE `gender` DISABLE KEYS */;
INSERT INTO `gender` VALUES (1,'мужской','муж'),(2,'женский','жен');
/*!40000 ALTER TABLE `gender` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `god`
--

DROP TABLE IF EXISTS `god`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `god` (
  `god_id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `first_name` varchar(40) DEFAULT NULL,
  `last_name` varchar(40) NOT NULL,
  `middle_name` varchar(40) DEFAULT NULL,
  `created_at` int(11) DEFAULT NULL,
  `updated_at` int(11) DEFAULT NULL,
  `is_deleted` tinyint(3) NOT NULL DEFAULT 0,
  PRIMARY KEY (`god_id`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8 COLLATE=utf8_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `god`
--

LOCK TABLES `god` WRITE;
/*!40000 ALTER TABLE `god` DISABLE KEYS */;
INSERT INTO `god` VALUES (1,'богов','бог','богович',1512501446,1512501446,0);
/*!40000 ALTER TABLE `god` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `group`
--

DROP TABLE IF EXISTS `group`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `group` (
  `group_id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `group_type_id` int(11) NOT NULL,
  `academic_year` smallint(4) unsigned NOT NULL,
  `reduced_entry_year` smallint(4) unsigned DEFAULT NULL,
  `msu_faculty_id` int(11) DEFAULT NULL,
  `education_type_id` int(11) DEFAULT NULL,
  `education_form_id` int(11) DEFAULT NULL,
  `is_deleted` tinyint(1) NOT NULL DEFAULT 0,
  `created_at` int(11) NOT NULL,
  `updated_at` int(11) NOT NULL,
  `parent_id` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`group_id`),
  KEY `group_fk_1_idx` (`group_type_id`),
  KEY `group_fk_2_idx` (`msu_faculty_id`),
  KEY `group_fk_3_idx` (`education_type_id`),
  KEY `group_fk_4_idx` (`education_form_id`),
  CONSTRAINT `group_fk_1` FOREIGN KEY (`group_type_id`) REFERENCES `group_type` (`group_type_id`),
  CONSTRAINT `group_fk_2` FOREIGN KEY (`msu_faculty_id`) REFERENCES `msu_faculty` (`msu_faculty_id`),
  CONSTRAINT `group_fk_3` FOREIGN KEY (`education_type_id`) REFERENCES `education_type` (`education_type_id`),
  CONSTRAINT `group_fk_4` FOREIGN KEY (`education_form_id`) REFERENCES `education_form` (`education_form_id`)
) ENGINE=InnoDB AUTO_INCREMENT=11 DEFAULT CHARSET=utf8 COLLATE=utf8_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `group`
--

LOCK TABLES `group` WRITE;
/*!40000 ALTER TABLE `group` DISABLE KEYS */;
/*!40000 ALTER TABLE `group` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `group_type`
--

DROP TABLE IF EXISTS `group_type`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `group_type` (
  `group_type_id` int(11) NOT NULL,
  `name` varchar(255) NOT NULL,
  PRIMARY KEY (`group_type_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8 COLLATE=utf8_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `group_type`
--

LOCK TABLES `group_type` WRITE;
/*!40000 ALTER TABLE `group_type` DISABLE KEYS */;
INSERT INTO `group_type` VALUES (1,'Академическая'),(2,'Виртуальная');
/*!40000 ALTER TABLE `group_type` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `import`
--

DROP TABLE IF EXISTS `import`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `import` (
  `import_id` int(11) NOT NULL AUTO_INCREMENT,
  `import_type_id` int(11) NOT NULL,
  `file_timestamp` int(11) NOT NULL,
  `imported_at` int(11) NOT NULL,
  `is_success` tinyint(1) NOT NULL,
  PRIMARY KEY (`import_id`),
  KEY `file_timestamp_idx` (`file_timestamp`),
  KEY `import_type_id_1_idx` (`import_type_id`),
  CONSTRAINT `import_type_id_1` FOREIGN KEY (`import_type_id`) REFERENCES `import_type` (`import_type_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8 COLLATE=utf8_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `import`
--

LOCK TABLES `import` WRITE;
/*!40000 ALTER TABLE `import` DISABLE KEYS */;
/*!40000 ALTER TABLE `import` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `import_type`
--

DROP TABLE IF EXISTS `import_type`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `import_type` (
  `import_type_id` int(11) NOT NULL,
  `name` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`import_type_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8 COLLATE=utf8_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `import_type`
--

LOCK TABLES `import_type` WRITE;
/*!40000 ALTER TABLE `import_type` DISABLE KEYS */;
INSERT INTO `import_type` VALUES (1,'Импорт из АИС Студент: студенты'),(2,'Импорт из АИС Студент: оценки, приказы'),(3,'Импорт из АИС Педнагрузка: преподаватели, emailы, ставки, ответственные'),(4,'Импорт из АИС Педнагрузка: педнагрузка'),(5,'Импорт из АИС Студент: работы'),(6,'Импорт из кадровой шины: подразделения');
/*!40000 ALTER TABLE `import_type` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `login_attempt`
--

DROP TABLE IF EXISTS `login_attempt`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `login_attempt` (
  `login_attempt_id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `created_at` int(11) NOT NULL,
  `user_id` int(11) DEFAULT NULL,
  `password` varchar(255) DEFAULT NULL,
  `is_deleted` tinyint(1) NOT NULL DEFAULT 0,
  `email` varchar(255) DEFAULT NULL,
  `ip` varchar(15) DEFAULT NULL,
  PRIMARY KEY (`login_attempt_id`),
  KEY `created_at_idx1` (`created_at`),
  KEY `user_id_8_idx` (`user_id`),
  CONSTRAINT `user_id_3` FOREIGN KEY (`user_id`) REFERENCES `user` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=36 DEFAULT CHARSET=utf8 COLLATE=utf8_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `login_attempt`
--

LOCK TABLES `login_attempt` WRITE;
/*!40000 ALTER TABLE `login_attempt` DISABLE KEYS */;
INSERT INTO `login_attempt` VALUES (31,1735151507,1,'123456',0,'god@lk.local','95.24.24.123'),(32,1737365051,1,'123456',0,'god@lk.local','193.39.160.48'),(33,1750437405,1,'123456',0,'god@lk.local','93.180.9.10'),(34,1750782039,NULL,'vFu7(Mn9eVx',0,'andrey.mizerov@rcc.msu.ru','93.180.9.10'),(35,1750782069,1,'123456',0,'god@lk.local','93.180.9.10');
/*!40000 ALTER TABLE `login_attempt` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `migration`
--

DROP TABLE IF EXISTS `migration`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `migration` (
  `version` varchar(180) NOT NULL,
  `apply_time` int(11) DEFAULT NULL,
  PRIMARY KEY (`version`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `migration`
--

LOCK TABLES `migration` WRITE;
/*!40000 ALTER TABLE `migration` DISABLE KEYS */;
INSERT INTO `migration` VALUES ('m000000_000000_base',1735150293),('m241110_145605_initial_db_creation',1735150301);
/*!40000 ALTER TABLE `migration` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `msu_faculty`
--

DROP TABLE IF EXISTS `msu_faculty`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `msu_faculty` (
  `msu_faculty_id` int(11) NOT NULL COMMENT 'Код факультета МГУ',
  `name` varchar(255) NOT NULL COMMENT 'Название факультета',
  `abbreviation` varchar(20) DEFAULT NULL COMMENT 'Сокращенное название факультета',
  `site_url` varchar(255) DEFAULT NULL,
  `name_genetive_case` varchar(255) DEFAULT NULL,
  `subdivision_type_id` int(10) unsigned NOT NULL DEFAULT 1,
  `description` text DEFAULT NULL,
  `guid` varchar(36) DEFAULT NULL,
  `is_deleted` tinyint(1) DEFAULT 0,
  `import_type_id` int(11) unsigned DEFAULT NULL,
  PRIMARY KEY (`msu_faculty_id`),
  KEY `msu_faculty_fk_1_idx` (`subdivision_type_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8 COLLATE=utf8_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `msu_faculty`
--

LOCK TABLES `msu_faculty` WRITE;
/*!40000 ALTER TABLE `msu_faculty` DISABLE KEYS */;
INSERT INTO `msu_faculty` VALUES (1,'Механико-математический факультет','мехм','mech.math.msu.su/','механико-математического факультета',32,NULL,'72d7750f-ec78-11d9-b9f3-0030052fe0b5',0,6),(2,'Факультет вычислительной математики и кибернетики','вмик','www.cmc.msu.ru/','факультета вычислительной математики и кибернетики',32,NULL,'72d7753c-ec78-11d9-b9f3-0030052fe0b5',0,6),(3,'Физический факультет','физ','www.phys.msu.ru/','физического факультета',32,NULL,'72d77547-ec78-11d9-b9f3-0030052fe0b5',0,6),(4,'Химический факультет','хим','www.chem.msu.su/','химического факультета',32,NULL,'72d7754c-ec78-11d9-b9f3-0030052fe0b5',0,6),(5,'Биологический факультет','био','www.bio.msu.ru/','биологического факультета',32,NULL,'8b17750c-c84f-11de-9d56-002215ccd8cb',0,6),(6,'Факультет почвоведения','почв','www.soil.msu.ru/','факультета почвоведения',32,NULL,'72d77543-ec78-11d9-b9f3-0030052fe0b5',0,6),(7,'Геологический факультет','геол','www.geol.msu.ru/','геологического факультета',32,NULL,'bc121c1a-6273-11df-86c9-0002b3cc3ea1',0,6),(8,'Географический факультет','геогр','www.geogr.msu.ru/','географического факультета',32,NULL,'72d774f9-ec78-11d9-b9f3-0030052fe0b5',0,6),(9,'Факультет наук о материалах','фнм','www.fnm.msu.ru/','факультета наук о материалах',32,NULL,'72d77542-ec78-11d9-b9f3-0030052fe0b5',0,6),(10,'Факультет фундаментальной медицины','ффм','www.fbm.msu.ru/','факультета фундаментальной медицины ',32,NULL,'f61d1488-2cee-11df-984e-0002b3cc3ea1',0,6),(11,'Исторический факультет','ист','www.hist.msu.ru/','исторического факультета',32,NULL,'72d77506-ec78-11d9-b9f3-0030052fe0b5',0,6),(12,'Филологический факультет','филол','www.philol.msu.ru/','филологического факультета',32,NULL,'72d77549-ec78-11d9-b9f3-0030052fe0b5',0,6),(13,'Философский факультет','филос','www.philos.msu.ru/','философского факультета',32,NULL,'72d7754a-ec78-11d9-b9f3-0030052fe0b5',0,6),(14,'Экономический факультет','экон','www.econ.msu.ru/','экономического факультета',32,NULL,'72d77556-ec78-11d9-b9f3-0030052fe0b5',0,6),(15,'Юридический факультет','юр','www.law.msu.ru/','юридического факультета',32,NULL,'72d77559-ec78-11d9-b9f3-0030052fe0b5',0,6),(16,'Факультет журналистики','журн','www.journ.msu.ru/','факультета журналистики',32,NULL,'72d7753e-ec78-11d9-b9f3-0030052fe0b5',0,6),(17,'Факультет психологии','психол','www.psy.msu.ru/','факультета психологии',32,NULL,'72d77544-ec78-11d9-b9f3-0030052fe0b5',0,6),(18,'Институт стран Азии и Африки','ИСАА','www.iaas.msu.ru/','института стран Азии и Африки',32,NULL,'72d77504-ec78-11d9-b9f3-0030052fe0b5',0,6),(19,'Социологический факультет','соц','www.socio.msu.ru/','социологического факультета',32,NULL,'72d77524-ec78-11d9-b9f3-0030052fe0b5',0,6),(20,'Факультет иностранных языков и регионоведения','ин.яз','www.ffl.msu.ru/','факультета иностранных языков и регионоведения',32,NULL,'72d7753f-ec78-11d9-b9f3-0030052fe0b5',0,6),(21,'Факультет биоинженерии и биоинформатики','фбб','www.fbb.msu.ru/','факультета биоинженерии и биоинформатики',32,NULL,'72d7753a-ec78-11d9-b9f3-0030052fe0b5',0,6),(22,'Факультет фундаментальной физико-химической инженерии','фффхи','www.physchem.msu.ru/','факультета фундаментальной физико-химической инженерии',32,NULL,'6b510212-47c9-11db-91d1-505054503030',0,6),(23,'Высшая школа инновационного бизнеса','ин.б','www.hsib.msu.ru/','высшей школы инновационного бизнеса',32,NULL,'f61d1490-2cee-11df-984e-0002b3cc3ea1',0,6),(24,'Высшая школа государственного администрирования','адм','www.anspa.ru/','высшей школы государственного администрирования',32,NULL,'f61d148a-2cee-11df-984e-0002b3cc3ea1',0,6),(25,'Высшая школа государственного аудита','ауд','www.audit.msu.ru/','высшей школы государственного аудита',32,NULL,'4af6e13c-01d6-11e0-a37a-000255dc4467',0,6),(26,'Высшая школа (факультет) телевидения','вшт','www.ftv.msu.ru/','высшей школы телевидения',32,NULL,'da0b0e88-14e7-11e5-8186-005056b93200',0,6),(27,'Высшая школа современных социальных наук','ВШССН','vshssn.msu.ru/','высшей школы современных социальных наук',32,NULL,'7832759e-0311-11de-8fa2-0002b3cc3ea1',0,6),(28,'Факультет политологии','Полит.','polit.msu.ru/','факультета политологии',32,NULL,'a0ffb5f7-f28d-11dd-9614-0002b3cc3ea1',0,6),(29,'Высшая школа культурной политики и управления в гуманитарной сфере','кпу','hsscm.msu.ru/','высшей школы культурной политики и управления в гуманитарной сфере',32,NULL,'10a36bb0-d398-11e0-bed9-000255dc4467',0,6),(30,'Факультет искусств','фи','www.arts.msu.ru/','факультета искусств',32,NULL,'72d77540-ec78-11d9-b9f3-0030052fe0b5',0,6),(31,'Факультет государственного управления','фгу','www.spa.msu.ru/','факультета государственного управления',32,NULL,'72d77546-ec78-11d9-b9f3-0030052fe0b5',0,6),(32,'Высшая школа бизнеса','вшб','gsba.msu.ru/','высшей школы бизнеса',32,NULL,'72d774f7-ec78-11d9-b9f3-0030052fe0b5',0,6),(33,'Факультет мировой политики','фмп','www.fmp.msu.ru/','факультета мировой политики',32,NULL,'72d77541-ec78-11d9-b9f3-0030052fe0b5',0,6),(34,'Московская школа экономики','мшэ','www.mse-msu.ru/','московской школы экономики',32,NULL,'72d77510-ec78-11d9-b9f3-0030052fe0b5',0,6),(35,'Факультет глобальных процессов','фгп','www.fgp.msu.ru/','факультета глобальных процессов',32,NULL,'72d7753d-ec78-11d9-b9f3-0030052fe0b5',0,6),(36,'Высшая школа перевода','вшп','esti.msu.ru/','высшей школы перевода',32,NULL,'d8aa45e4-7180-11dc-91d8-505054503030',0,6),(37,'Высшая школа управления и инноваций','уи','www.hsmi.msu.ru/','высшей школы управления и инноваций',32,NULL,'f61d148c-2cee-11df-984e-0002b3cc3ea1',0,6),(38,'Биотехнологический факультет','биотех','','биотехнологического факультета',32,NULL,'56c36054-b5ad-11e3-ae61-005056b93200',0,6),(39,'Факультет космических исследований','Косм',NULL,'факультета космических исследований',32,NULL,'9a1be3f5-0e32-11e7-8b40-005056b93200',0,6),(53,'Факультет педагогического образования','фпо','www.fpo.msu.ru/','факультета педагогического образования',32,NULL,'4a925525-6291-11dc-91d8-505054503030',0,6),(54,'Факультет дополнительного образования','фдо','www.fdo.msu.ru/','факультета дополнительного образования',1,NULL,NULL,0,NULL),(60,'Казахстанский филиал','Казахстанский филиал','www.msu.kz/','Казахстанского филиала',1,NULL,NULL,0,NULL),(67,'ФИЛИАЛ МГУ в г. Ереване','Филиал в Ереване',NULL,'Филиала МГУ в городе Ереване',1,NULL,NULL,0,NULL),(68,'Филиал МГУ в г. Душанбе','Филиал в Душанбе','msu.tj/','филиала МГУ в г. Душанбе',1,NULL,NULL,0,NULL),(69,'Филиал в г. Баку','Филиал в Баку','www.msu.az/','филиала МГУ в г. Баку',33,NULL,'f61d1498-2cee-11df-984e-0002b3cc3ea1',0,6),(70,'Филиал МГУ в г. Ташкент','Филиал в Ташкенте','uz.msu.ru/','филиала МГУ в г. Ташкент',1,NULL,NULL,0,NULL),(79,'Филиал МГУ в г. Пущино','Филиал в Пущино','www.pushchino.msu.ru/','филиала МГУ в г. Пущино',33,NULL,'72d77548-ec78-11d9-b9f3-0030052fe0b5',0,6),(89,'Филиал МГУ в г. Сарове','Саров','','филиала МГУ в г. Сарове',1,NULL,NULL,0,NULL),(90,'Филиал МГУ в г. Севастополе','Филиал в Севастополе','www.msusevastopol.net/','филиала МГУ в г. Севастополе',33,NULL,'72d77555-ec78-11d9-b9f3-0030052fe0b5',0,6),(99,'МОСКОВСКИЙ ГОСУДАРСТВЕННЫЙ УНИВЕРСИТЕТ имени М.В.ЛОМОНОСОВА','МГУ',NULL,'МОСКОВСКИЙ ГОСУДАРСТВЕННЫЙ УНИВЕРСИТЕТ имени М.В.ЛОМОНОСОВА',2,NULL,NULL,0,NULL),(111,'Название факультета','','','',1,'','',1,NULL),(112,'Название факультета','AAA','asdfasdf','Название факультета',1,'<p>asdfadf</p>','adsfasdf',1,6),(200,'Институт механики МГУ','Институт механики','','института механики МГУ',2,NULL,NULL,0,NULL),(240,'Институт русского языка и культуры','ИРЯиК',NULL,'ИНСТИТУТ РУССКОГО ЯЗЫКА И КУЛЬТУРЫ',9,NULL,'a5e388d2-3725-11e3-a139-005056b967a6',0,6),(255,'Институт теоретической и математической физики','ИТиМФ','','института теоретической и математической физики',1,NULL,NULL,0,NULL),(301,'Международный биотехнологический центр','МБТЦ МГУ',NULL,'МЕЖДУНАРОДНЫЙ БИОТЕХНОЛОГИЧЕКИЙ ЦЕНТР МГУ',34,NULL,'72d7750c-ec78-11d9-b9f3-0030052fe0b5',0,6),(302,'Международный учебно-научный лазерный центр','МУНЛЦ МГУ',NULL,'МЕЖДУНАРОДНЫЙ УЧЕБНО-НАУЧНЫЙ ЛАЗЕРНЫЙ ЦЕНТР МГУ',34,NULL,'72d7750d-ec78-11d9-b9f3-0030052fe0b5',0,6),(402,'Подготовительное отделение','ПОДГ ОТД',NULL,'ПОДГОТОВИТЕЛЬНОЕ ОТДЕЛЕНИЕ МГУ',19,NULL,'72d77520-ec78-11d9-b9f3-0030052fe0b5',0,6),(403,'Специализированный учебно-научный центр (факультет) - школа-интернат имени А.Н.Колмогорова МГУ имени М.В.Ломоносова','СУНЦ',NULL,'СУНЦ МГУ',8,NULL,'72d77525-ec78-11d9-b9f3-0030052fe0b5',0,6),(404,'Университетская гимназия (школа-интернат) МГУ имени М.В.Ломоносова','ШИ МГУ',NULL,'УНИВЕРСИТЕТСКАЯ ГИМНАЗИЯ (ШКОЛА-ИНТЕРНАТ) МГУ',8,NULL,'4b254777-5fb1-11e6-8fb0-005056b93200',0,6),(666,'Управление академической политики, учебно-методической деятельности и организации учебного процесса','УАПиОУП',NULL,'Управления академической политики и организации учебного процесса',30,NULL,'72d77529-ec78-11d9-b9f3-0030052fe0b5',0,6),(896,'Кафедра физического воспитания и спорта','КАФ ФИЗ-РЫ',NULL,'КАФЕДРА ФИЗИЧЕСКОГО ВОСПИТАНИЯ МГУ',11,NULL,'0564a3dc-f487-11de-ae96-0002b3cc3ea1',0,6),(897,'Управление делами и делопроизводства',NULL,NULL,NULL,30,NULL,'72d7752a-ec78-11d9-b9f3-0030052fe0b5',0,6),(898,'Секретариат Ученого совета МГУ',NULL,NULL,NULL,24,NULL,'8a2712f6-ec78-11d9-b9f3-0030052fe0b5',0,6),(899,'Управление научной политики',NULL,NULL,NULL,30,NULL,'c21a0cc6-5f96-11ea-d998-005056b934cc',0,6),(900,'Управление международных отношений',NULL,NULL,NULL,30,NULL,'a2ab7d88-5eca-11ea-a38e-005056b934cc',0,6),(901,'Управление развития интернационализации',NULL,NULL,NULL,30,NULL,'74f2db36-5ecd-11ea-a38e-005056b934cc',0,6),(902,'Управление мониторинга ресурсного обеспечения и закупочной деятельности',NULL,NULL,NULL,30,NULL,'3841edf8-d877-11e9-4998-005056b934cc',0,6),(903,'Управление по общим вопросам',NULL,NULL,NULL,30,NULL,'f0e683e0-c39a-11eb-bd88-005056b934cc',0,6),(904,'Управление дополнительного образования',NULL,NULL,NULL,30,NULL,'72d77532-ec78-11d9-b9f3-0030052fe0b5',0,6),(905,'Управление социальной инфраструктуры МГУ',NULL,NULL,NULL,30,NULL,'6eb7e29a-dfcb-11eb-aa85-005056b934cc',0,6),(906,'Управление организации научно-исследовательских работ и подготовки научных кадров',NULL,NULL,NULL,30,NULL,'06bdd63c-5f97-11ea-d998-005056b934cc',0,6),(907,'Управление кадров и кадровой политики',NULL,NULL,NULL,30,NULL,'72d7752c-ec78-11d9-b9f3-0030052fe0b5',0,6),(908,'Планово-финансовое управление',NULL,NULL,NULL,30,NULL,'72d7751f-ec78-11d9-b9f3-0030052fe0b5',0,6),(909,'Центральная бухгалтерия',NULL,NULL,NULL,30,NULL,'72d77552-ec78-11d9-b9f3-0030052fe0b5',0,6),(910,'Управление протокольных мероприятий',NULL,NULL,NULL,30,NULL,'72d77534-ec78-11d9-b9f3-0030052fe0b5',0,6),(911,'Юридическое управление',NULL,NULL,NULL,30,NULL,'72d7755a-ec78-11d9-b9f3-0030052fe0b5',0,6),(912,'Управление обеспечения безопасного функционирования МГУ',NULL,NULL,NULL,30,NULL,'72d77530-ec78-11d9-b9f3-0030052fe0b5',0,6),(913,'Аналитическая служба',NULL,NULL,NULL,27,NULL,'72d77558-ec78-11d9-b9f3-0030052fe0b5',0,6),(914,'Контрольно-ревизионное управление',NULL,NULL,NULL,30,NULL,'72d77509-ec78-11d9-b9f3-0030052fe0b5',0,6),(915,'Отдел охраны труда',NULL,NULL,NULL,18,NULL,'72d7751d-ec78-11d9-b9f3-0030052fe0b5',0,6),(916,'Центр по делам гражданской обороны и чрезвычайным ситуациям',NULL,NULL,NULL,34,NULL,'72d77550-ec78-11d9-b9f3-0030052fe0b5',0,6),(917,'Центр средств массовой информации',NULL,NULL,NULL,34,NULL,'72d77551-ec78-11d9-b9f3-0030052fe0b5',0,6),(918,'Редакция оперативного радиовещания',NULL,NULL,NULL,22,NULL,'72d77522-ec78-11d9-b9f3-0030052fe0b5',0,6),(919,'Первое управление',NULL,NULL,NULL,30,NULL,'72d7751e-ec78-11d9-b9f3-0030052fe0b5',0,6),(920,'Управление организационного обеспечения',NULL,NULL,NULL,30,NULL,'4f01faa4-c39b-11eb-bd88-005056b934cc',0,6),(921,'Управление Программой развития Московского университета',NULL,NULL,NULL,30,NULL,'4e18c3dc-aca7-11e2-b529-005056b967a6',0,6),(922,'Управление по работе с талантливой молодежью',NULL,NULL,NULL,30,NULL,'3da52a27-1f14-11e0-8ae0-000255dc4467',0,6),(923,'Управление по информатизации, организации и сопровождению мероприятий',NULL,NULL,NULL,30,NULL,'0206b79c-6da4-11ea-3594-005056b934cc',0,6),(924,'Центр развития электронных образовательных ресурсов',NULL,NULL,NULL,34,NULL,'82edc813-9478-11e3-82db-005056b93200',0,6),(925,'Центр информации и медиакоммуникаций МГУ',NULL,NULL,NULL,34,NULL,'939b0169-51e0-11e3-8fa9-005056b967a6',0,6),(926,'Общественно-информационный центр',NULL,NULL,NULL,34,NULL,'72d7751b-ec78-11d9-b9f3-0030052fe0b5',0,6),(927,'Второй (военно-мобилизационный) отдел',NULL,NULL,NULL,18,NULL,'af0e86c3-defc-11e2-903e-005056b967a6',0,6),(928,'Управление имущественных и арендных отношений',NULL,NULL,NULL,30,NULL,'5c2c0ca6-7c3c-11e7-9190-005056b93200',0,6),(929,'Медицинский научно-образовательный институт МГУ',NULL,NULL,NULL,9,NULL,'82c6dfea-eaa2-11ee-9ba2-005056b96f20',0,6),(930,'Военный учебный центр',NULL,NULL,NULL,34,NULL,'b8b3a5fc-b36b-11e9-1190-005056b934cc',0,6),(931,'Филиал МГУ в г. Копере',NULL,NULL,NULL,33,NULL,'f7c35530-5581-11eb-c485-005056b934cc',0,6),(932,'Филиал МГУ в городе Ереване',NULL,NULL,NULL,33,NULL,'b3332bf2-5581-11eb-c485-005056b934cc',0,6),(933,'Филиал МГУ в городе Душанбе',NULL,NULL,NULL,33,NULL,'8c818cec-5581-11eb-c485-005056b934cc',0,6),(934,'Филиал в г. Ташкенте',NULL,NULL,NULL,33,NULL,'888f077a-557e-11eb-d997-005056b934cc',0,6),(935,'Совместный университет МГУ-ППИ в Шеньчжене',NULL,NULL,NULL,33,NULL,'61e589e0-0927-11ef-965e-005056b96f20',0,6),(936,'Филиал Московского государственного университета имени М.В.Ломоносова в городе Грозном',NULL,NULL,NULL,33,NULL,'fe66a3b8-e35c-11ed-9e81-005056b96f20',0,6),(937,'Филиал Московского государственного университета имени М.В.Ломоносова в городе Сарове',NULL,NULL,NULL,33,NULL,'02bf3b0e-c79a-11eb-9393-005056b934cc',0,6),(938,'НИИ механики МГУ',NULL,NULL,NULL,9,NULL,'72d77517-ec78-11d9-b9f3-0030052fe0b5',0,6),(939,'Научно-исследовательский институт ядерной физики имени Д.В.Скобельцына',NULL,NULL,NULL,9,NULL,'72d7751a-ec78-11d9-b9f3-0030052fe0b5',0,6),(940,'Государственный астрономический институт имени П.К.Штернберга',NULL,NULL,NULL,9,NULL,'72d774f8-ec78-11d9-b9f3-0030052fe0b5',0,6),(941,'Научно-исследовательский институт физико-химической биологии им. А.Н.Белозерского',NULL,NULL,NULL,9,NULL,'72d77519-ec78-11d9-b9f3-0030052fe0b5',0,6),(942,'Научно-исследовательский институт и музей антропологии им. Д.Н.Анучина',NULL,NULL,NULL,9,NULL,'72d77516-ec78-11d9-b9f3-0030052fe0b5',0,6),(943,'Научно-учебный музей землеведения',NULL,NULL,NULL,15,NULL,'72d77513-ec78-11d9-b9f3-0030052fe0b5',0,6),(944,'Научно-учебный музей истории МГУ',NULL,NULL,NULL,15,NULL,'72d77514-ec78-11d9-b9f3-0030052fe0b5',0,6),(945,'Институт переподготовки и повышения квалификации Московского государственного университета имени М.В.Ломоносова',NULL,NULL,NULL,9,NULL,'72d77505-ec78-11d9-b9f3-0030052fe0b5',0,6),(946,'Институт теоретических проблем микромира им. Н.Н.Боголюбова',NULL,NULL,NULL,9,NULL,'72d77518-ec78-11d9-b9f3-0030052fe0b5',0,6),(947,'Институт математических исследований сложных систем',NULL,NULL,NULL,9,NULL,'72d77500-ec78-11d9-b9f3-0030052fe0b5',0,6),(948,'Институт экологического почвоведения',NULL,NULL,NULL,9,NULL,'72d77502-ec78-11d9-b9f3-0030052fe0b5',0,6),(949,'Институт проблем информационной безопасности',NULL,NULL,NULL,9,NULL,'72d77503-ec78-11d9-b9f3-0030052fe0b5',0,6),(950,'Центр международного образования',NULL,NULL,NULL,34,NULL,'72d77554-ec78-11d9-b9f3-0030052fe0b5',0,6),(951,'Центр интенсивного обучения иностранным языкам',NULL,NULL,NULL,34,NULL,'72d7754d-ec78-11d9-b9f3-0030052fe0b5',0,6),(952,'Центр общественных наук при МГУ',NULL,NULL,NULL,34,NULL,'72d7754e-ec78-11d9-b9f3-0030052fe0b5',0,6),(953,'Институт комплексных исследований образования',NULL,NULL,NULL,9,NULL,'1f76e32f-3be8-11da-91c6-505054503030',0,6),(954,'Русско-германский институт науки и культуры',NULL,NULL,NULL,9,NULL,'72d77523-ec78-11d9-b9f3-0030052fe0b5',0,6),(955,'Франко-русский центр по прикладной математике и информатике им. А.М.Ляпунова',NULL,NULL,NULL,34,NULL,'72d7754b-ec78-11d9-b9f3-0030052fe0b5',0,6),(956,'Научная библиотека МГУ',NULL,NULL,NULL,2,NULL,'72d77512-ec78-11d9-b9f3-0030052fe0b5',0,6),(957,'Научная библиотека Московского общества испытателей природы',NULL,NULL,NULL,2,NULL,'72d77511-ec78-11d9-b9f3-0030052fe0b5',0,6),(958,'Институт мировой культуры МГУ',NULL,NULL,NULL,9,NULL,'72d77501-ec78-11d9-b9f3-0030052fe0b5',0,6),(959,'Центр трансфера технологий',NULL,NULL,NULL,34,NULL,'2d19c464-6e50-11ee-9105-005056b96f20',0,6),(960,'Межфакультетская кафедра математического моделирования и компьютерных исследований',NULL,NULL,NULL,11,NULL,'72d7750e-ec78-11d9-b9f3-0030052fe0b5',0,6),(961,'Научно-образовательный центр компьютерного моделирования и безопасных технологий',NULL,NULL,NULL,34,NULL,'9b81abfa-da76-11de-ae96-0002b3cc3ea1',0,6),(962,'Международные высшие гидрологические курсы под эгидой ЮНЕСКО',NULL,NULL,NULL,13,NULL,'72d7750b-ec78-11d9-b9f3-0030052fe0b5',0,6),(963,'Учебно-научный центр по переподготовке и повышению квалификации кадров в области экологии, рационального природопользования',NULL,NULL,NULL,34,NULL,'72d77557-ec78-11d9-b9f3-0030052fe0b5',0,6),(964,'Научно-исследовательский вычислительный центр',NULL,NULL,NULL,9,NULL,'72d77515-ec78-11d9-b9f3-0030052fe0b5',0,6),(965,'Кафедра высокопроизводительных вычислений',NULL,NULL,NULL,11,NULL,'bff65666-06fb-11de-8fa2-0002b3cc3ea1',0,6),(966,'Евразийский центр по продовольственной безопасности(Аграрный центр МГУ)',NULL,NULL,NULL,34,NULL,'2d331117-f627-11e0-af95-000255dc4467',0,6),(967,'Медицинский научно-образовательный центр МГУ имени М.В.Ломоносова',NULL,NULL,NULL,34,NULL,'563d3ce0-8a9c-11e0-a777-000255dc4467',0,6),(968,'Межфакультетский научно-образовательный центр МГУ в г. Пущино',NULL,NULL,NULL,34,NULL,'42a13868-6d37-11e3-b059-005056b967a6',0,6),(969,'Учебно-опытный почвенно-экологический центр МГУ',NULL,NULL,NULL,34,NULL,'72d77539-ec78-11d9-b9f3-0030052fe0b5',0,6),(970,'Учебно-научный Центр государственного строительства и подготовки управленческих кадров',NULL,NULL,NULL,34,NULL,'f2fa0772-e31a-11df-8025-000255dc4467',0,6),(971,'Головной центр тестирования иностранных граждан',NULL,NULL,NULL,34,NULL,'95804928-9bca-11ed-9d5b-005056b93961',0,6),(972,'Институт перспективных исследований мозга МГУ',NULL,NULL,NULL,34,NULL,'ab925b58-bf75-11e5-b486-005056b93200',0,6),(973,'Французский университетский колледж МГУ имени М.В.Ломоносова',NULL,NULL,NULL,32,NULL,'dccf7f75-f8d2-11e6-aa84-005056b93200',0,6),(974,'Научно-образовательный центр компетенций в области цифровой экономики',NULL,NULL,NULL,34,NULL,'897e9ed2-b4cd-11e7-b27e-005056b93200',0,6),(975,'Центр стратегии развития образования МГУ',NULL,NULL,NULL,9,NULL,'c5eea01c-42b4-11e2-bdca-005056b967a6',0,6),(976,'Общеуниверситетский центр художественных и природных коллекций МГУ',NULL,NULL,NULL,34,NULL,'5918c703-c1de-11e6-96f5-005056b93200',0,6),(977,'Национальная антидопинговая лаборатория (институт)',NULL,NULL,NULL,9,NULL,'4d49b745-aa67-11e7-ba99-005056b93200',0,6),(978,'Институт функциональной геномики',NULL,NULL,NULL,9,NULL,'58f71c32-d21c-11e8-a502-005056b93200',0,6),(979,'Научно-образовательный центр прикладной медицины и пищевой безопасности',NULL,NULL,NULL,34,NULL,'1d3d1470-4f8a-11e8-a6e7-005056b93200',0,6),(980,'Институт физико-химических основ функционирования сетей нейронов и искусственного интеллекта',NULL,NULL,NULL,9,NULL,'c37d6bdd-3a9d-11e9-9db5-005056b93200',0,6),(981,'Центр фундаментальной и прикладной математики МГУ - отделение Московского центра фундаментальной и прикладной математики',NULL,NULL,NULL,34,NULL,'1ab059f4-4371-11ea-0381-005056b934cc',0,6),(982,'Общеуниверситетская кафедра \"Защита и действия населения в чрезвычайных ситуациях\"',NULL,NULL,NULL,11,NULL,'2c240af8-b36d-11e9-1190-005056b934cc',0,6),(983,'Центр \"Сверхзвук\" МГУ',NULL,NULL,NULL,34,NULL,'cf30b1a8-888a-11eb-348c-005056b934cc',0,6),(984,'Центр популяризации научных знаний',NULL,NULL,NULL,34,NULL,'c943428c-e299-11df-8025-000255dc4467',0,6),(985,'Центр инжиниринга перспективных технологий  МГУ',NULL,NULL,NULL,34,NULL,'2564c394-5508-11e4-ab14-005056b93200',0,6),(986,'Ректорский центр студенческого спорта',NULL,NULL,NULL,34,NULL,'aedcb97a-3d2f-11e6-a3e0-005056b93200',0,6),(987,'Институт перспективных исследований проблем искусственного интеллекта и интеллектуальных систем',NULL,NULL,NULL,9,NULL,'d9359a6c-cc7f-11ec-e09c-005056b93961',0,6),(988,'Центр компетенций РЖД в области квантовых коммуникаций',NULL,NULL,NULL,34,NULL,'5bbb2592-e1a7-11ec-4c9e-005056b93961',0,6),(989,'Центр компетенций НТИ в области квантовых технологий',NULL,NULL,NULL,34,NULL,'d6a9595a-e1a6-11ec-4c9e-005056b93961',0,6),(990,'Дирекция инженерной эксплуатации',NULL,NULL,NULL,27,NULL,'f61d1494-2cee-11df-984e-0002b3cc3ea1',0,6),(991,'Управление капитального строительства и инфраструктурного развития',NULL,NULL,NULL,30,NULL,'8064922c-e5e5-11e9-df8a-005056b934cc',0,6),(992,'Управление общежитиями',NULL,NULL,NULL,30,NULL,'72d77531-ec78-11d9-b9f3-0030052fe0b5',0,6),(993,'Управление хозяйственно-технической эксплуатации',NULL,NULL,NULL,30,NULL,'b17284db-6fea-11dc-91d8-505054503030',0,6),(994,'Инженерно-техническая служба лабораторного корпуса \"А\"',NULL,NULL,NULL,27,NULL,'72d774fe-ec78-11d9-b9f3-0030052fe0b5',0,6),(995,'Инженерно-техническая служба лабораторного корпуса \"Б\"',NULL,NULL,NULL,27,NULL,'72d774ff-ec78-11d9-b9f3-0030052fe0b5',0,6),(996,'Автомобильный цех МГУ имени М.В.Ломоносова',NULL,NULL,NULL,27,NULL,'ac551b68-2e62-11de-afc6-0002b3cc3ea1',0,6),(997,'Контрольно-пропускная служба',NULL,NULL,NULL,27,NULL,'72d77508-ec78-11d9-b9f3-0030052fe0b5',0,6),(998,'Управление капитального и текущего ремонта объектов МГУ имени М.В.Ломоносова',NULL,NULL,NULL,30,NULL,'fe54b618-5503-11ed-2298-005056b93961',0,6),(999,'Дирекция по капитальному строительству, реконструкции и капитальному ремонту объектов МГУ имени М.В.Ломоносова',NULL,NULL,NULL,23,NULL,'e1d83026-b66d-11ec-da8d-005056b93961',0,6),(1000,'Филиал Московского государственного университета имени М.В.Ломоносова в Дубне',NULL,NULL,NULL,33,NULL,'3dd7a790-bc16-11ed-8223-005056b93961',0,6),(1001,'Первый университетский лицей имени Н.И.Лобачевского - филиал Московского государственного университета имени М.В.Ломоносова в городе Усть-Лабинске',NULL,NULL,NULL,33,NULL,'c67c664e-47ee-11ee-8a51-005056b96f20',0,6),(1002,'Культурный центр',NULL,NULL,NULL,34,NULL,'f61d1486-2cee-11df-984e-0002b3cc3ea1',0,6),(1003,'Издательский Дом (Типография) МГУ',NULL,NULL,NULL,17,NULL,'acb279fb-3c11-11e5-9df8-005056b93200',0,6),(1004,'Санаторий-профилакторий',NULL,NULL,NULL,25,NULL,'72dd1d5c-e0ff-11db-91d8-505054503030',0,6),(1005,'Комбинат питания',NULL,NULL,NULL,12,NULL,'321db554-d4df-11eb-f086-005056b934cc',0,6),(1006,'Детский сад № 82',NULL,NULL,NULL,6,NULL,'72d774fb-ec78-11d9-b9f3-0030052fe0b5',0,6),(1007,'Крымский учебно-научный центр имени профессора А.А.Богданова',NULL,NULL,NULL,34,NULL,'3e024853-8687-11e4-82d7-005056b93200',0,6),(1008,'Пансионат \"Солнечный\" МГУ',NULL,NULL,NULL,25,NULL,'6ff44e2c-1445-11e1-86fc-000255dc4467',0,6),(1009,'Крымская астрономическая станция',NULL,NULL,NULL,1,NULL,'fd29f8f3-8c07-11e4-82d7-005056b93200',0,6),(1010,'Мещерский экологический учебно-научный центр',NULL,NULL,NULL,34,NULL,'7fe0f4f0-9a93-11e2-8e73-005056b967a6',0,6),(1011,'Факультет военного обучения',NULL,NULL,NULL,32,NULL,'72d7753b-ec78-11d9-b9f3-0030052fe0b5',0,6),(1012,'Руководство университета',NULL,NULL,NULL,24,NULL,'82f41a27-ec78-11d9-b9f3-0030052fe0b5',0,6),(1013,'Учебно-научный центр новых информационных технологий',NULL,NULL,NULL,34,NULL,'72d77527-ec78-11d9-b9f3-0030052fe0b5',0,6),(1014,'Учебно-научный центр по проблемам национальной безопасности России',NULL,NULL,NULL,34,NULL,'72d77528-ec78-11d9-b9f3-0030052fe0b5',0,6),(1015,'Управление инновационной политики и международного  сотрудничества',NULL,NULL,NULL,30,NULL,'72d7752b-ec78-11d9-b9f3-0030052fe0b5',0,6),(1016,'Управление капитального строительства',NULL,NULL,NULL,30,NULL,'72d7752d-ec78-11d9-b9f3-0030052fe0b5',0,6),(1017,'Управление международного сотрудничества.',NULL,NULL,NULL,30,NULL,'72d7752e-ec78-11d9-b9f3-0030052fe0b5',0,6),(1018,'Управление научной политики и организации научных исследований',NULL,NULL,NULL,30,NULL,'72d7752f-ec78-11d9-b9f3-0030052fe0b5',0,6),(1019,'Управление материально-технического и организационного обеспечения',NULL,NULL,NULL,30,NULL,'72d77533-ec78-11d9-b9f3-0030052fe0b5',0,6),(1020,'Управление социального развития',NULL,NULL,NULL,30,NULL,'72d77535-ec78-11d9-b9f3-0030052fe0b5',0,6),(1021,'Центр переподготовки научно-педагогических кадров',NULL,NULL,NULL,34,NULL,'72d7754f-ec78-11d9-b9f3-0030052fe0b5',0,6),(1022,'Управление международного образовательного сотрудничества',NULL,NULL,NULL,30,NULL,'5f1861b7-fb6f-11e3-8517-005056b93200',0,6),(1023,'Управление анализа кадрового потенциала',NULL,NULL,NULL,30,NULL,'3da52a2b-1f14-11e0-8ae0-000255dc4467',0,6),(1024,'Управление программой развития Московского университета.',NULL,NULL,NULL,30,NULL,'3da52a2d-1f14-11e0-8ae0-000255dc4467',0,6),(1025,'Служба эксплуатации Ломоносовского корпуса',NULL,NULL,NULL,27,NULL,'416a3e03-6c37-11e2-8c84-005056b967a6',0,6),(1026,'Представительство МГУ в Крыму',NULL,NULL,NULL,33,NULL,'eda91a0c-82d7-11e1-8fa6-000255dc4467',0,6),(1027,'Управление хозяйственно-технической эксплуатации.',NULL,NULL,NULL,30,NULL,'72d77536-ec78-11d9-b9f3-0030052fe0b5',0,6),(1028,'Управление делами, административной и социальной политики',NULL,NULL,NULL,30,NULL,'1ae19152-92b4-11dc-91de-505054503030',0,6),(1029,'Управление социального обеспечения',NULL,NULL,NULL,30,NULL,'c4fceb8d-2115-11df-984e-0002b3cc3ea1',0,6),(1030,'Управление непрерывного и дополнительного образования',NULL,NULL,NULL,30,NULL,'45487747-213f-11df-984e-0002b3cc3ea1',0,6),(1031,'Представительство - Южная станция МГУ',NULL,NULL,NULL,33,NULL,'42a13866-6d37-11e3-b059-005056b967a6',0,6),(1032,'Управление информации и медиакоммуникаций',NULL,NULL,NULL,30,NULL,'f9c90eba-c0f6-11e5-b486-005056b93200',0,6),(1033,'Управление внеучебной работы и поддержки студенческих инициатив',NULL,NULL,NULL,30,NULL,'aba12ab3-cf00-11e5-b486-005056b93200',0,6),(1034,'Управление информатизации',NULL,NULL,NULL,30,NULL,'4bd37d09-3357-11e0-b78c-000255dc4467',0,6),(1035,'Детский сад № 250',NULL,NULL,NULL,6,NULL,'72d774fc-ec78-11d9-b9f3-0030052fe0b5',0,6),(1036,'Детский сад № 983',NULL,NULL,NULL,6,NULL,'72d774fd-ec78-11d9-b9f3-0030052fe0b5',0,6),(1037,'Общеуниверситетский отдел печати',NULL,NULL,NULL,18,NULL,'72d7751c-ec78-11d9-b9f3-0030052fe0b5',0,6),(1038,'Подмосковный филиал в Черноголовке',NULL,NULL,NULL,33,NULL,'72d77521-ec78-11d9-b9f3-0030052fe0b5',0,6),(1039,'Учебно-научный межфакультетский и междисциплинарный центр магнитной томографии и спектроскопии',NULL,NULL,NULL,34,NULL,'72d77526-ec78-11d9-b9f3-0030052fe0b5',0,6),(1040,'Учебный физкультурно-оздоровительный центр',NULL,NULL,NULL,34,NULL,'72d77537-ec78-11d9-b9f3-0030052fe0b5',0,6),(1041,'Учебно-научный центр  социологических исследований',NULL,NULL,NULL,34,NULL,'72d77538-ec78-11d9-b9f3-0030052fe0b5',0,6),(1042,'Отдел имущественных и арендных отношений',NULL,NULL,NULL,18,NULL,'82f419ad-ec78-11d9-b9f3-0030052fe0b5',0,6),(1043,'Управление контрактной и закупочной деятельности',NULL,NULL,NULL,30,NULL,'6771285d-2790-11e8-bb32-005056b93200',0,6),(1044,'Управление международного сотрудничества',NULL,NULL,NULL,30,NULL,'1fec8016-747d-11e8-ba2b-005056b93200',0,6),(1045,'Централизованная диспетчерская служба транспортного пропускного режима МГУ',NULL,NULL,NULL,27,NULL,'5699ffba-e6c8-11ea-349a-005056b934cc',0,6);
/*!40000 ALTER TABLE `msu_faculty` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `oauth_access_tokens`
--

DROP TABLE IF EXISTS `oauth_access_tokens`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `oauth_access_tokens` (
  `access_token` varchar(40) NOT NULL,
  `client_id` varchar(80) NOT NULL,
  `user_id` varchar(80) DEFAULT NULL,
  `expires` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `scope` varchar(2000) DEFAULT NULL,
  PRIMARY KEY (`access_token`),
  KEY `oauth_access_tokens_fk_1` (`client_id`),
  CONSTRAINT `oauth_access_tokens_fk_1` FOREIGN KEY (`client_id`) REFERENCES `oauth_clients` (`client_id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8 COLLATE=utf8_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `oauth_access_tokens`
--

LOCK TABLES `oauth_access_tokens` WRITE;
/*!40000 ALTER TABLE `oauth_access_tokens` DISABLE KEYS */;
/*!40000 ALTER TABLE `oauth_access_tokens` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `oauth_authorization_codes`
--

DROP TABLE IF EXISTS `oauth_authorization_codes`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `oauth_authorization_codes` (
  `authorization_code` varchar(40) NOT NULL,
  `client_id` varchar(80) NOT NULL,
  `user_id` varchar(80) DEFAULT NULL,
  `redirect_uri` varchar(1000) DEFAULT NULL,
  `expires` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `scope` varchar(2000) DEFAULT NULL,
  `id_token` varchar(500) DEFAULT NULL,
  PRIMARY KEY (`authorization_code`),
  KEY `oauth_authorization_codes_fk_1` (`client_id`),
  CONSTRAINT `oauth_authorization_codes_fk_1` FOREIGN KEY (`client_id`) REFERENCES `oauth_clients` (`client_id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8 COLLATE=utf8_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `oauth_authorization_codes`
--

LOCK TABLES `oauth_authorization_codes` WRITE;
/*!40000 ALTER TABLE `oauth_authorization_codes` DISABLE KEYS */;
/*!40000 ALTER TABLE `oauth_authorization_codes` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `oauth_clients`
--

DROP TABLE IF EXISTS `oauth_clients`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `oauth_clients` (
  `client_id` varchar(80) NOT NULL,
  `client_secret` varchar(80) NOT NULL,
  `redirect_uri` varchar(1000) NOT NULL,
  `grant_types` varchar(80) DEFAULT NULL,
  `scope` varchar(2000) DEFAULT NULL,
  `user_id` varchar(80) DEFAULT NULL,
  PRIMARY KEY (`client_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8 COLLATE=utf8_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `oauth_clients`
--

LOCK TABLES `oauth_clients` WRITE;
/*!40000 ALTER TABLE `oauth_clients` DISABLE KEYS */;
INSERT INTO `oauth_clients` VALUES ('api.v1','p_tBhvFRv92sMx3xI2-HVHoapBrH04tE',' ','client_credentials refresh_token',NULL,'1'),('exam.distant.msu.ru','oAAbobIeUZD5kgqkXtSn1L8BBUrtPnpy','http://exam.distant.msu.ru/cb',NULL,NULL,NULL);
/*!40000 ALTER TABLE `oauth_clients` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `oauth_refresh_tokens`
--

DROP TABLE IF EXISTS `oauth_refresh_tokens`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `oauth_refresh_tokens` (
  `refresh_token` varchar(40) NOT NULL,
  `client_id` varchar(80) NOT NULL,
  `user_id` varchar(80) DEFAULT NULL,
  `expires` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `scope` varchar(2000) DEFAULT NULL,
  PRIMARY KEY (`refresh_token`),
  KEY `oauth_refresh_tokens_fk_1` (`client_id`),
  CONSTRAINT `oauth_refresh_tokens_fk_1` FOREIGN KEY (`client_id`) REFERENCES `oauth_clients` (`client_id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8 COLLATE=utf8_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `oauth_refresh_tokens`
--

LOCK TABLES `oauth_refresh_tokens` WRITE;
/*!40000 ALTER TABLE `oauth_refresh_tokens` DISABLE KEYS */;
/*!40000 ALTER TABLE `oauth_refresh_tokens` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `repair_request_status`
--

DROP TABLE IF EXISTS `repair_request_status`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `repair_request_status` (
  `repair_request_status_id` int(10) unsigned NOT NULL,
  `name` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`repair_request_status_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8 COLLATE=utf8_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `repair_request_status`
--

LOCK TABLES `repair_request_status` WRITE;
/*!40000 ALTER TABLE `repair_request_status` DISABLE KEYS */;
INSERT INTO `repair_request_status` VALUES (1,'Новая'),(2,'В работе'),(3,'Принято'),(4,'Частично принято'),(5,'Отклонено');
/*!40000 ALTER TABLE `repair_request_status` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `repair_request_type`
--

DROP TABLE IF EXISTS `repair_request_type`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `repair_request_type` (
  `repair_request_type_id` int(11) NOT NULL,
  `name` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`repair_request_type_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8 COLLATE=utf8_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `repair_request_type`
--

LOCK TABLES `repair_request_type` WRITE;
/*!40000 ALTER TABLE `repair_request_type` DISABLE KEYS */;
INSERT INTO `repair_request_type` VALUES (1,'Ремонт'),(2,'Закупка оборудования'),(3,'Закупка мебели');
/*!40000 ALTER TABLE `repair_request_type` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `room`
--

DROP TABLE IF EXISTS `room`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `room` (
  `room_id` int(10) unsigned NOT NULL AUTO_INCREMENT COMMENT 'Аудитория',
  `building_id` int(10) unsigned NOT NULL COMMENT 'Здание',
  `sector_id` int(10) unsigned DEFAULT NULL COMMENT 'Сектор',
  `floor_min` smallint(6) DEFAULT NULL COMMENT 'Нижний этаж аудитории',
  `floor_max` smallint(6) DEFAULT NULL COMMENT 'Верхний этаж аудитории',
  `room_number` varchar(50) DEFAULT NULL COMMENT 'Номер аудитории',
  `name` varchar(100) DEFAULT NULL COMMENT 'Название аудитории',
  `keys_location` varchar(255) DEFAULT NULL COMMENT 'Местонахождение ключей от аудитории',
  `doors` varchar(255) DEFAULT NULL COMMENT 'Двери, их число и номера',
  `entrance` varchar(255) DEFAULT NULL COMMENT 'Вход в аудиторию (этаж, № двери)',
  `windows` varchar(255) DEFAULT NULL COMMENT 'Окна (число, расположение)',
  `equipment_manager` varchar(255) DEFAULT NULL COMMENT 'Ответственный за оборудование',
  `furniture_manager` varchar(255) DEFAULT NULL COMMENT 'Ответственный за мебель',
  `room_status_id` int(11) NOT NULL COMMENT 'Статус аудитории',
  `comment` varchar(255) DEFAULT NULL COMMENT 'Комментарий',
  `is_unassigned` tinyint(1) NOT NULL DEFAULT 0 COMMENT 'Принадлежность к нераспределенному фонду',
  `is_fit_for_disabled` tinyint(1) NOT NULL DEFAULT 0 COMMENT 'Доступность для лиц с ограниченными возможностями',
  `is_deleted` tinyint(1) NOT NULL DEFAULT 0 COMMENT 'Метка на удаление',
  `created_at` int(11) DEFAULT NULL,
  `updated_at` int(11) DEFAULT NULL,
  `created_user_id` int(11) DEFAULT NULL COMMENT 'Кем создан',
  `updated_user_id` int(11) DEFAULT NULL COMMENT 'Кем обновлен',
  `version` bigint(20) NOT NULL DEFAULT 0,
  `area` decimal(9,2) DEFAULT NULL,
  `msu_faculty_id` int(11) DEFAULT NULL,
  `room_type_id` int(10) unsigned NOT NULL DEFAULT 1,
  `number_of_windows` tinyint(3) unsigned DEFAULT NULL,
  `area_of_windows` decimal(9,2) DEFAULT NULL,
  `room_illumination_type_id` int(11) DEFAULT NULL,
  `room_flooring_type_id` int(11) DEFAULT NULL,
  `responsible_for_fire_safety` varchar(255) DEFAULT NULL,
  `number_of_doors` tinyint(4) DEFAULT NULL,
  PRIMARY KEY (`room_id`),
  KEY `room_fk_1_idx` (`building_id`),
  KEY `room_fk_2_idx` (`room_status_id`),
  KEY `room_fk_3_idx` (`sector_id`),
  KEY `room_fk_4_idx` (`created_user_id`),
  KEY `room_fk_5_idx` (`updated_user_id`),
  KEY `room_fk_6_idx` (`msu_faculty_id`),
  KEY `room_fk_7_idx` (`room_type_id`),
  KEY `room_fk_8_idx` (`room_illumination_type_id`),
  KEY `room_fk_9_idx` (`room_flooring_type_id`),
  CONSTRAINT `room_fk_1` FOREIGN KEY (`building_id`) REFERENCES `building` (`building_id`),
  CONSTRAINT `room_fk_2` FOREIGN KEY (`room_status_id`) REFERENCES `room_status` (`room_status_id`),
  CONSTRAINT `room_fk_3` FOREIGN KEY (`sector_id`) REFERENCES `sector` (`sector_id`),
  CONSTRAINT `room_fk_4` FOREIGN KEY (`created_user_id`) REFERENCES `user` (`id`),
  CONSTRAINT `room_fk_5` FOREIGN KEY (`updated_user_id`) REFERENCES `user` (`id`),
  CONSTRAINT `room_fk_6` FOREIGN KEY (`msu_faculty_id`) REFERENCES `msu_faculty` (`msu_faculty_id`),
  CONSTRAINT `room_fk_7` FOREIGN KEY (`room_type_id`) REFERENCES `room_type` (`room_type_id`),
  CONSTRAINT `room_fk_8` FOREIGN KEY (`room_illumination_type_id`) REFERENCES `room_illumination_type` (`room_illumination_type_id`),
  CONSTRAINT `room_fk_9` FOREIGN KEY (`room_flooring_type_id`) REFERENCES `room_flooring_type` (`room_flooring_type_id`)
) ENGINE=InnoDB AUTO_INCREMENT=1369 DEFAULT CHARSET=utf8 COLLATE=utf8_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `room`
--

LOCK TABLES `room` WRITE;
/*!40000 ALTER TABLE `room` DISABLE KEYS */;
INSERT INTO `room` VALUES (1,1,1,12,12,'1205','','','','','','','',1,'',0,0,0,1535453572,1735151518,NULL,1,4,52.00,1,1,1,NULL,NULL,NULL,'',1),(2,1,1,12,12,'1206','','','','','','','',1,'',0,0,0,1535454224,1579683783,NULL,NULL,1,52.90,1,1,1,NULL,NULL,NULL,'',1),(3,1,1,12,12,'1207','','','','','','','',1,'',0,0,0,1537879911,1579683738,NULL,NULL,5,52.50,1,1,1,NULL,NULL,2,'',1),(4,1,1,12,12,'1208','','','','','','','',1,'',0,0,0,1537881722,1537881957,NULL,NULL,2,83.00,1,1,1,NULL,NULL,NULL,'',1),(5,1,1,12,12,'1212','','','','','','','',1,'',0,0,0,1537882228,1537882383,NULL,NULL,1,59.80,1,1,1,NULL,NULL,NULL,'',1),(6,1,1,12,12,'1213','','','','','','','',1,'',0,0,0,1579508521,1579508576,NULL,NULL,0,59.80,1,1,1,NULL,NULL,NULL,'',1),(7,1,1,17,17,'1708','','','','','','','',1,'',0,0,0,1579508833,1579509483,NULL,NULL,2,26.00,8,1,1,NULL,NULL,NULL,'',1),(8,1,1,3,3,'301','','','','','','','',1,'',0,0,0,1579508913,1579509145,NULL,NULL,2,52.10,7,1,1,NULL,NULL,NULL,'',1),(9,1,1,17,17,'1717','','','','','','','',1,'',0,0,0,1579509042,1579509471,NULL,NULL,1,21.30,8,1,1,NULL,NULL,NULL,'',1),(10,1,1,3,3,'308','','','','','','','',1,'',0,0,0,1579509046,1579509173,NULL,NULL,1,58.20,7,1,1,NULL,NULL,NULL,'',1),(11,1,1,4,4,'413','','','','','','','',1,'',0,0,0,1579509234,1579509255,NULL,NULL,0,37.30,7,1,1,NULL,NULL,NULL,'',1),(12,1,1,4,4,'415','','','','','','','',1,'',0,0,0,1579509325,1579509346,NULL,NULL,0,130.60,7,1,1,NULL,NULL,NULL,'',1),(13,1,1,17,17,'1720','','','','','','','',1,'',0,0,0,1579509438,1579509456,NULL,NULL,0,26.00,8,1,1,NULL,NULL,NULL,'',1),(14,1,1,4,4,'417','','','','','','','',1,'',0,0,0,1579509531,1579509558,NULL,NULL,0,37.50,7,1,1,NULL,NULL,NULL,'',1),(15,1,1,17,17,'1722','','','','','','','',1,'',0,0,0,1579509595,1579509608,NULL,NULL,0,54.20,8,1,1,NULL,NULL,NULL,'',1),(16,1,1,4,4,'418','','','','','','','',1,'',0,0,0,1579509602,1579509616,NULL,NULL,0,18.70,7,1,1,NULL,NULL,NULL,'',1),(17,1,1,4,4,'419а','','','','','','','',1,'',0,0,0,1579509649,1579509663,NULL,NULL,0,11.80,7,1,1,NULL,NULL,NULL,'',1),(18,1,1,18,18,'1801','','','','','','','',1,'',0,0,0,1579509670,1579509682,NULL,NULL,0,81.20,8,1,1,NULL,NULL,NULL,'',1),(19,1,1,5,5,'511','','','','','','','',1,'',0,0,0,1579509698,1579509714,NULL,NULL,0,41.50,7,1,1,NULL,NULL,NULL,'',1),(20,1,1,5,5,'514','','','','','','','',1,'',0,0,0,1579509763,1579509778,NULL,NULL,0,41.70,7,1,1,NULL,NULL,NULL,'',1),(21,1,1,18,18,'1804','','','','','','','',1,'',0,0,0,1579509788,1579509805,NULL,NULL,0,53.60,8,1,1,NULL,NULL,NULL,'',1),(22,1,1,6,6,'608','','','','','','','',1,'',0,0,0,1579509836,1579509859,NULL,NULL,0,56.40,7,1,1,NULL,NULL,NULL,'',1),(23,2,4,1,2,'В1','','','','','','','',1,'',0,0,0,1579509873,1579785127,NULL,NULL,3,187.90,13,1,1,NULL,NULL,NULL,'',1),(24,1,1,18,18,'1805','','','','','','','',1,'',0,0,0,1579509937,1579509962,NULL,NULL,0,53.10,8,1,1,NULL,NULL,NULL,'',1),(25,1,1,6,6,'610','','','','','','','',1,'',0,0,0,1579509945,1579509965,NULL,NULL,0,39.70,7,1,1,NULL,NULL,NULL,'',1),(26,1,1,6,6,'611','','','','','','','',1,'',0,0,0,1579510025,1579510046,NULL,NULL,0,220.80,7,1,1,NULL,NULL,NULL,'',1),(27,1,1,18,18,'1806','','','','','','','',1,'',0,0,0,1579510034,1579510048,NULL,NULL,0,84.10,8,1,1,NULL,NULL,NULL,'',1),(28,2,4,1,2,'В2','\"Лосев-центр\"','','','','','','',1,'',0,0,0,1579510039,1579785108,NULL,NULL,3,345.00,13,1,1,NULL,NULL,NULL,'',1),(29,1,1,6,6,'612','','','','','','','',1,'',0,0,0,1579510141,1579510166,NULL,NULL,0,39.70,7,1,1,NULL,NULL,NULL,'',1),(30,1,1,18,18,'1807','','','','','','','',1,'',0,0,0,1579510143,1579510159,NULL,NULL,0,142.00,8,1,1,NULL,NULL,NULL,'',1),(31,1,1,7,7,'724','','','','','','','',1,'',0,0,0,1579510207,1579510221,NULL,NULL,0,10.90,7,1,1,NULL,NULL,NULL,'',1),(32,1,1,18,18,'1812','','','','','','','',1,'',0,0,0,1579510214,1579510318,NULL,NULL,0,53.00,8,1,1,NULL,NULL,NULL,'',1),(33,1,1,18,18,'1813','','','','','','','',1,'',0,0,0,1579510259,1579510274,NULL,NULL,0,53.40,8,1,1,NULL,NULL,NULL,'',1),(34,1,1,8,8,'801','','','','','','','',1,'',0,0,0,1579510260,1579510274,NULL,NULL,0,54.70,7,1,1,NULL,NULL,NULL,'',1),(35,2,6,1,2,'Д2','','','','','','','',1,'',0,0,0,1579510306,1579785090,NULL,NULL,1,187.90,13,1,1,NULL,NULL,NULL,'',1),(36,1,1,8,8,'803','','','','','','','',1,'',0,0,0,1579510337,1579510353,NULL,NULL,0,52.90,7,1,1,NULL,NULL,NULL,'',1),(37,1,1,18,18,'1814','','','','','','','',1,'',0,0,0,1579510375,1579682088,NULL,NULL,0,25.90,8,1,1,NULL,NULL,NULL,'',1),(38,1,1,8,8,'804','','','','','','','',1,'',0,0,0,1579510412,1579510425,NULL,NULL,0,52.70,7,1,1,NULL,NULL,NULL,'',1),(39,1,1,8,8,'805','','','','','','','',1,'',0,0,0,1579510458,1579510471,NULL,NULL,0,25.70,7,1,1,NULL,NULL,NULL,'',1),(40,1,1,8,8,'816','','','','','','','',1,'',0,0,0,1579510503,1579513185,NULL,NULL,0,42.20,7,1,1,NULL,NULL,NULL,'',1),(41,2,5,2,2,'г226it','','','','','','','',1,'',0,0,0,1579510541,1579785066,NULL,NULL,2,59.30,13,1,1,NULL,NULL,NULL,'',1),(42,1,1,8,8,'824а','','','','','','','',1,'',0,0,0,1579510549,1579510562,NULL,NULL,0,25.00,7,1,1,NULL,NULL,NULL,'',1),(43,1,1,19,19,'1903','','','','','','','',1,'',0,0,0,1579510557,1579510566,NULL,NULL,0,37.80,8,1,1,NULL,NULL,NULL,'',1),(44,1,1,8,8,'825','','','','','','','',1,'',0,0,0,1579510596,1579510758,NULL,NULL,0,51.90,7,1,1,NULL,NULL,NULL,'',1),(45,1,1,19,19,'1906','','','','','','','',1,'',0,0,0,1579510603,1579510613,NULL,NULL,0,54.30,8,1,1,NULL,NULL,NULL,'',1),(46,2,5,2,2,'г232it','','','','','','','',1,'',0,0,0,1579510617,1579785048,NULL,NULL,2,79.50,13,1,1,NULL,NULL,NULL,'',1),(47,1,1,19,19,'1907','','','','','','','',1,'',0,0,0,1579510686,1579510700,NULL,NULL,0,53.70,8,1,1,NULL,NULL,NULL,'',1),(48,1,1,19,19,'1915','','','','','','','',1,'',0,0,0,1579510737,1579682059,NULL,NULL,0,55.70,8,1,1,NULL,NULL,NULL,'',1),(49,1,1,8,8,'826','','','','','','','',1,'',0,0,0,1579510797,1579510811,NULL,NULL,0,54.60,7,1,1,NULL,NULL,NULL,'',1),(50,1,1,19,19,'1918','','','','','','','',1,'',0,0,0,1579510831,1579510842,NULL,NULL,0,84.50,8,1,1,NULL,NULL,NULL,'',1),(51,1,1,19,19,'1919','','','','','','','',1,'',0,0,0,1579510891,1579510904,NULL,NULL,0,46.40,8,1,1,NULL,NULL,NULL,'',1),(52,1,1,19,19,'1920','','','','','','','',1,'',0,0,0,1579510946,1579510957,NULL,NULL,0,98.70,8,1,1,NULL,NULL,NULL,'',1),(53,1,1,20,20,'2003','','','','','','','',1,'',0,0,0,1579511024,1579682139,NULL,NULL,0,53.90,8,1,1,NULL,NULL,NULL,'',1),(54,1,1,20,20,'2004','','','','','','','',1,'',0,0,0,1579511081,1579682154,NULL,NULL,0,54.80,8,1,1,NULL,NULL,NULL,'',1),(55,1,1,20,20,'2005','','','','','','','',1,'',0,0,0,1579511116,1579511132,NULL,NULL,0,26.60,8,1,1,NULL,NULL,NULL,'',1),(56,1,1,20,20,'2012','','','','','','','',1,'',0,0,0,1579511169,1579511193,NULL,NULL,0,55.10,8,1,1,NULL,NULL,NULL,'',1),(57,1,1,20,20,'2016','','','','','','','',1,'',0,0,0,1579511226,1579519230,NULL,NULL,1,23.10,8,1,1,NULL,NULL,NULL,'',1),(58,1,1,20,20,'2017','','','','','','','',1,'',0,0,0,1579511273,1579511283,NULL,NULL,0,53.90,8,1,1,NULL,NULL,NULL,'',1),(59,1,1,8,8,'828','','','','','','','',1,'',0,0,0,1579512876,1579512890,NULL,NULL,0,61.50,7,1,1,NULL,NULL,NULL,'',1),(60,1,1,8,8,'829','','','','','','','',1,'',0,0,0,1579512921,1579512936,NULL,NULL,0,59.50,7,1,1,NULL,NULL,NULL,'',1),(61,1,1,8,8,'830','','','','','','','',1,'',0,0,0,1579512983,1579512997,NULL,NULL,0,60.00,7,1,1,NULL,NULL,NULL,'',1),(62,1,1,8,8,'831','','','','','','','',1,'',0,0,0,1579513028,1579513039,NULL,NULL,0,20.60,7,1,1,NULL,NULL,NULL,'',1),(63,1,1,8,8,'832','','','','','','','',1,'',0,0,0,1579513072,1579513085,NULL,NULL,0,21.10,7,1,1,NULL,NULL,NULL,'',1),(64,1,1,8,8,'833','','','','','','','',1,'',0,0,0,1579513120,1579513132,NULL,NULL,0,18.40,7,1,1,NULL,NULL,NULL,'',1),(65,3,NULL,1,2,'П-7','','','','','','','',1,'',0,0,0,1579513333,1579601204,NULL,NULL,3,132.70,12,1,1,NULL,NULL,NULL,'',1),(66,3,NULL,1,2,'П-9','','','','','','','',1,'',0,0,0,1579513490,1579601218,NULL,NULL,1,205.60,12,1,1,NULL,NULL,NULL,'',1),(67,3,NULL,1,2,'П-11','','','','','','','',1,'',0,0,0,1579513538,1579601231,NULL,NULL,1,135.30,12,1,1,NULL,NULL,NULL,'',1),(68,3,NULL,10,10,'1060','','','','','','','',1,'',0,0,0,1579513600,1579513611,NULL,NULL,0,86.10,12,1,1,NULL,NULL,NULL,'',1),(69,3,NULL,8,8,'827','','','','','','','',1,'',0,0,0,1579513643,1579513657,NULL,NULL,0,50.90,12,1,1,NULL,NULL,NULL,'',1),(70,1,1,12,12,'12-24','','','','','','','',1,'',0,0,0,1579513648,1579514077,NULL,NULL,1,84.50,1,1,1,NULL,NULL,NULL,'',1),(71,3,NULL,8,8,'843а','','','','','','','',1,'',0,0,0,1579513685,1579513822,NULL,NULL,1,50.50,12,1,1,NULL,NULL,NULL,'',1),(72,1,1,12,12,'12-25','','','','','','','',1,'',0,0,0,1579513727,1579514114,NULL,NULL,1,62.00,1,1,1,NULL,NULL,NULL,'',1),(73,1,1,13,13,'13-02','','','','','','','',1,'',0,0,0,1579513781,1579514138,NULL,NULL,1,54.70,1,1,1,NULL,NULL,NULL,'',1),(74,1,1,13,13,'13-03','','','','','','','',1,'',0,0,0,1579513834,1579514167,NULL,NULL,1,52.20,1,1,1,NULL,NULL,NULL,'',1),(75,3,NULL,8,8,'852','','','','','','','',1,'',0,0,0,1579513877,1579513887,NULL,NULL,0,33.70,12,1,1,NULL,NULL,NULL,'',1),(76,1,1,20,20,'2018','','','','','','','',1,'',0,0,0,1579513911,1579513938,NULL,NULL,0,53.90,8,1,1,NULL,NULL,NULL,'',1),(77,1,1,13,13,'13-04','','','','','','','',1,'',0,0,0,1579513916,1579514195,NULL,NULL,1,52.40,1,1,1,NULL,NULL,NULL,'',1),(78,3,NULL,10,10,'1055','','','','','','','',1,'',0,0,0,1579513932,1579513942,NULL,NULL,0,33.50,12,1,1,NULL,NULL,NULL,'',1),(79,3,NULL,10,10,'1057','','','','','','','',1,'',0,0,0,1579513970,1579513979,NULL,NULL,0,33.30,12,1,1,NULL,NULL,NULL,'',1),(80,1,1,20,20,'2022','','','','','','','',1,'',0,0,0,1579513976,1579513989,NULL,NULL,0,54.20,8,1,1,NULL,NULL,NULL,'',1),(81,1,1,20,20,'2023','','','','','','','',1,'',0,0,0,1579514019,1579682179,NULL,NULL,1,12.00,8,1,1,NULL,NULL,NULL,'',1),(82,3,NULL,10,10,'1059','','','','','','','',1,'',0,0,0,1579514034,1579514048,NULL,NULL,0,35.50,12,1,1,NULL,NULL,NULL,'',1),(83,3,NULL,10,10,'1065','','','','','','','',1,'',0,0,0,1579514102,1579514113,NULL,NULL,0,33.80,12,1,1,NULL,NULL,NULL,'',1),(84,1,1,20,20,'2024','','','','','','','',1,'',0,0,0,1579514118,1579514128,NULL,NULL,0,54.20,8,1,1,NULL,NULL,NULL,'',1),(85,3,NULL,9,9,'956','','','','','','','',1,'',0,0,0,1579514145,1579514157,NULL,NULL,0,33.50,12,1,1,NULL,NULL,NULL,'',1),(86,1,1,21,21,'2104','','','','','','','',1,'',0,0,0,1579514171,1579514198,NULL,NULL,0,54.00,8,1,1,NULL,NULL,NULL,'',1),(87,3,NULL,9,9,'957','','','','','','','',1,'',0,0,0,1579514185,1579514194,NULL,NULL,0,33.00,12,1,1,NULL,NULL,NULL,'',1),(88,3,NULL,9,9,'971','','','','','','','',1,'',0,0,0,1579514224,1579514234,NULL,NULL,0,33.30,12,1,1,NULL,NULL,NULL,'',1),(89,1,1,13,13,'13-06','','','','','','','',1,'',0,0,0,1579514259,1579514277,NULL,NULL,0,83.80,1,1,1,NULL,NULL,NULL,'',1),(90,1,1,21,21,'2109','','','','','','','',1,'',0,0,0,1579514270,1579514280,NULL,NULL,0,177.00,8,1,1,NULL,NULL,NULL,'',1),(91,3,NULL,9,9,'973','','','','','','','',1,'',0,0,0,1579514273,1579514293,NULL,NULL,0,34.00,12,1,1,NULL,NULL,NULL,'',1),(92,1,1,21,21,'2116','','','','','','','',1,'',0,0,0,1579514318,1579515136,NULL,NULL,2,53.70,8,1,1,NULL,NULL,NULL,'',1),(93,3,NULL,9,9,'974','','','','','','','',1,'',0,0,0,1579514323,1579514333,NULL,NULL,0,33.70,12,1,1,NULL,NULL,NULL,'',1),(94,1,1,13,13,'13-11','','','','','','','',1,'',0,0,0,1579514323,1579514336,NULL,NULL,0,83.20,1,1,1,NULL,NULL,NULL,'',1),(95,3,NULL,8,8,'811','','','','','','','',1,'',0,0,0,1579514363,1579514379,NULL,NULL,0,34.00,12,1,1,NULL,NULL,NULL,'',1),(96,1,1,13,13,'13-20','','','','','','','',1,'',0,0,0,1579514377,1579514392,NULL,NULL,0,38.20,1,1,1,NULL,NULL,NULL,'',1),(97,3,NULL,8,8,'847','','','','','','','',1,'',0,0,0,1579514428,1579514442,NULL,NULL,0,34.50,12,1,1,NULL,NULL,NULL,'',1),(98,1,1,21,21,'2117','','','','','','','',1,'',0,0,0,1579514431,1579514440,NULL,NULL,0,26.00,8,1,1,NULL,NULL,NULL,'',1),(99,1,1,13,13,'13-27','','','','','','','',1,'',0,0,0,1579514442,1579514457,NULL,NULL,0,38.70,1,1,1,NULL,NULL,NULL,'',1),(100,3,NULL,8,8,'851','','','','','','','',1,'',0,0,0,1579514479,1579514499,NULL,NULL,0,33.70,12,1,1,NULL,NULL,NULL,'',1),(101,1,1,22,22,'2204','','','','','','','',1,'',0,0,0,1579514483,1579514497,NULL,NULL,0,54.90,8,1,1,NULL,NULL,NULL,'',1),(102,1,1,22,22,'2215','','','','','','','',1,'',0,0,0,1579514526,1579514538,NULL,NULL,0,26.80,8,1,1,NULL,NULL,NULL,'',1),(103,3,NULL,8,8,'853','','','','','','','',1,'',0,0,0,1579514530,1579514543,NULL,NULL,0,33.20,12,1,1,NULL,NULL,NULL,'',1),(104,1,1,14,14,'14-02','','','','','','','',1,'',0,0,0,1579514563,1579514582,NULL,NULL,0,52.40,1,1,1,NULL,NULL,NULL,'',1),(105,3,NULL,8,8,'855','','','','','','','',1,'',0,0,0,1579514573,1579514584,NULL,NULL,0,17.40,12,1,1,NULL,NULL,NULL,'',1),(106,1,1,14,14,'14-03','','','','','','','',1,'',0,0,0,1579514623,1579514636,NULL,NULL,0,51.70,1,1,1,NULL,NULL,NULL,'',1),(107,3,NULL,8,8,'856','','','','','','','',1,'',0,0,0,1579514628,1579514643,NULL,NULL,0,34.50,12,1,1,NULL,NULL,NULL,'',1),(108,4,NULL,2,2,'201','','','','','','','',1,'',0,0,0,1579514659,1579514755,NULL,NULL,1,290.10,16,1,1,NULL,NULL,NULL,'',1),(109,1,NULL,14,14,'14-04','','','','','','','',1,'',0,0,0,1579514669,1579514683,NULL,NULL,0,51.70,1,1,1,NULL,NULL,NULL,'',1),(110,1,1,14,14,'14-05','','','','','','','',1,'',0,0,0,1579514741,1579514763,NULL,NULL,0,36.90,1,1,1,NULL,NULL,NULL,'',1),(111,3,NULL,10,10,'1001','','','','','','','',1,'',0,0,0,1579514766,1579514779,NULL,NULL,0,18.90,12,1,1,NULL,NULL,NULL,'',1),(112,3,NULL,10,10,'1002','','','','','','','',1,'',0,0,0,1579514821,1579514832,NULL,NULL,0,16.40,12,1,1,NULL,NULL,NULL,'',1),(113,1,1,14,14,'14-13','','','','','','','',1,'',0,0,0,1579514838,1579514856,NULL,NULL,0,52.10,1,1,1,NULL,NULL,NULL,'',1),(114,4,NULL,2,2,'232','','','','','','','',1,'',0,0,0,1579514853,1579514890,NULL,NULL,0,295.50,16,1,1,NULL,NULL,NULL,'',1),(115,3,NULL,10,10,'1003','','','','','','','',1,'',0,0,0,1579514870,1579514882,NULL,NULL,0,34.10,12,1,1,NULL,NULL,NULL,'',1),(116,1,1,14,14,'14-14','','','','','','','',1,'',0,0,0,1579514896,1579514939,NULL,NULL,0,52.20,1,1,1,NULL,NULL,NULL,'',1),(117,3,NULL,10,10,'1004','','','','','','','',1,'',0,0,0,1579514928,1579514942,NULL,NULL,0,16.40,12,1,1,NULL,NULL,NULL,'',1),(118,3,NULL,10,10,'1005','','','','','','','',1,'',0,0,0,1579514970,1579514980,NULL,NULL,0,16.40,12,1,1,NULL,NULL,NULL,'',1),(119,4,NULL,2,2,'233','','','','','','','',1,'',0,0,0,1579514974,1579515000,NULL,NULL,0,164.20,16,1,1,NULL,NULL,NULL,'',1),(120,1,1,14,14,'14-15','','','','','','','',1,'',0,0,0,1579515007,1579515020,NULL,NULL,0,52.20,1,1,1,NULL,NULL,NULL,'',1),(121,3,NULL,10,10,'1009','','','','','','','',1,'',0,0,0,1579515010,1579515020,NULL,NULL,0,16.50,12,1,1,NULL,NULL,NULL,'',1),(122,3,NULL,4,4,'418','','','','','','','',1,'',0,0,0,1579515025,1579679801,NULL,NULL,0,18.00,22,1,1,NULL,NULL,NULL,'',1),(123,3,NULL,10,10,'1013','','','','','','','',1,'',0,0,0,1579515054,1579515072,NULL,NULL,0,16.80,12,1,1,NULL,NULL,NULL,'',1),(124,1,1,15,15,'15-02','','','','','','','',1,'',0,0,0,1579515058,1579515071,NULL,NULL,0,52.40,1,1,1,NULL,NULL,NULL,'',1),(125,4,NULL,3,3,'308','','','','','','','',1,'',0,0,0,1579515060,1579515084,NULL,NULL,0,212.80,16,1,1,NULL,NULL,NULL,'',1),(126,1,1,15,15,'15-03','','','','','','','',1,'',0,0,0,1579515105,1579515117,NULL,NULL,0,52.40,1,1,1,NULL,NULL,NULL,'',1),(127,3,NULL,10,10,'1014','','','','','','','',1,'',0,0,0,1579515118,1579515129,NULL,NULL,0,16.50,12,1,1,NULL,NULL,NULL,'',1),(128,3,NULL,10,10,'1015','','','','','','','',1,'',0,0,0,1579515166,1579515177,NULL,NULL,0,16.90,12,1,1,NULL,NULL,NULL,'',1),(129,4,NULL,3,3,'324','','','','','','','',1,'',0,0,0,1579515172,1579515194,NULL,NULL,0,116.80,16,1,1,NULL,NULL,NULL,'',1),(130,3,NULL,4,4,'419','','','','','','','',1,'',0,0,0,1579515201,1579515215,NULL,NULL,0,36.00,22,1,1,NULL,NULL,NULL,'',1),(131,3,NULL,10,10,'1017','','','','','','','',1,'',0,0,0,1579515204,1579515216,NULL,NULL,0,17.00,12,1,1,NULL,NULL,NULL,'',1),(132,1,1,16,16,'16-03','','','','','','','',1,'',0,0,0,1579515235,1579515250,NULL,NULL,0,36.00,1,1,1,NULL,NULL,NULL,'',1),(133,3,NULL,10,10,'1021','','','','','','','',1,'',0,0,0,1579515247,1579515257,NULL,NULL,0,16.90,12,1,1,NULL,NULL,NULL,'',1),(134,4,NULL,3,3,'301','','','','','','','',1,'',0,0,0,1579515264,1579515297,NULL,NULL,0,17.20,16,1,1,NULL,NULL,NULL,'',1),(135,1,1,16,16,'16-04','','','','','','','',1,'',0,0,0,1579515300,1579515313,NULL,NULL,0,52.50,1,1,1,NULL,NULL,NULL,'',1),(136,3,NULL,10,10,'1027а','','','','','','','',1,'',0,0,0,1579515302,1579515317,NULL,NULL,0,15.90,12,1,1,NULL,NULL,NULL,'',1),(137,3,NULL,10,10,'1028','','','','','','','',1,'',0,0,0,1579515349,1579515358,NULL,NULL,0,16.10,12,1,1,NULL,NULL,NULL,'',1),(138,1,1,16,16,'16-08','','','','','','','',1,'',0,0,0,1579515358,1579515374,NULL,NULL,0,37.70,1,1,1,NULL,NULL,NULL,'',1),(139,4,NULL,3,3,'304','','','','','','','',1,'',0,0,0,1579515358,1579515378,NULL,NULL,0,43.60,16,1,1,NULL,NULL,NULL,'',1),(140,3,NULL,10,10,'1029','','','','','','','',1,'',0,0,0,1579515413,1579515426,NULL,NULL,0,16.20,12,1,1,NULL,NULL,NULL,'',1),(141,1,1,16,16,'16-13','','','','','','','',1,'',0,0,0,1579515425,1579515438,NULL,NULL,0,37.10,1,1,1,NULL,NULL,NULL,'',1),(142,3,NULL,4,4,'420','420-421','','','','','','',1,'',0,0,0,1579515437,1579515452,NULL,NULL,0,36.00,22,1,1,NULL,NULL,NULL,'',2),(143,1,1,16,16,'16-16','','','','','','','',1,'',0,0,0,1579515469,1579515484,NULL,NULL,0,51.80,1,1,1,NULL,NULL,NULL,'',1),(144,4,NULL,3,3,'305','','','','','','','',1,'',0,0,0,1579515476,1579515499,NULL,NULL,0,42.20,16,1,1,NULL,NULL,NULL,'',1),(145,3,NULL,4,4,'422','','','','','','','',1,'',0,0,0,1579515497,1579515523,NULL,NULL,0,18.00,22,1,1,NULL,NULL,NULL,'',1),(146,3,NULL,10,10,'1041а','','','','','','','',1,'',0,0,0,1579515525,1579515535,NULL,NULL,0,13.80,12,1,1,NULL,NULL,NULL,'',1),(147,1,1,16,16,'16-22','','','','','','','',1,'',0,0,0,1579515546,1579515558,NULL,NULL,0,37.70,1,1,1,NULL,NULL,NULL,'',1),(148,4,NULL,3,3,'306','','','','','','','',1,'',0,0,0,1579515572,1579515592,NULL,NULL,0,41.80,16,1,1,NULL,NULL,NULL,'',1),(149,3,NULL,4,4,'428','','','','','','','',1,'',0,0,0,1579515619,1579679829,NULL,NULL,0,18.00,22,1,1,NULL,NULL,NULL,'',1),(150,1,1,14,15,'14-08','','','','','','','',1,'',0,0,0,1579515627,1579515750,NULL,NULL,2,139.40,1,1,1,NULL,NULL,NULL,'',1),(151,3,NULL,4,4,'431','','','','','','','',1,'',0,0,0,1579515689,1579679938,NULL,NULL,0,18.00,22,1,1,NULL,NULL,NULL,'',1),(152,4,NULL,3,3,'307','','','','','','','',1,'',0,0,0,1579515729,1579515747,NULL,NULL,0,41.60,16,1,1,NULL,NULL,NULL,'',1),(153,3,NULL,4,4,'451','','','','','','','',1,'',0,0,0,1579515740,1579679962,NULL,NULL,0,36.00,22,1,1,NULL,NULL,NULL,'',1),(154,3,NULL,4,4,'452','','','','','','','',1,'',0,0,0,1579515768,1579515779,NULL,NULL,0,18.00,22,1,1,NULL,NULL,NULL,'',1),(155,1,1,16,17,'16-10','','','','','','','',1,'',0,0,0,1579515793,1579606683,NULL,NULL,1,169.40,1,1,1,NULL,NULL,NULL,'',2),(156,4,NULL,3,3,'310','','','','','','','',1,'',0,0,0,1579515839,1579515861,NULL,NULL,0,54.60,16,1,1,NULL,NULL,NULL,'',1),(157,3,NULL,4,4,'453','','','','','','','',1,'',0,0,0,1579515840,1579679989,NULL,NULL,0,36.00,22,1,1,NULL,NULL,NULL,'',1),(158,1,1,16,17,'16-24','','','','','','','',1,'',0,0,0,1579515862,1579515874,NULL,NULL,0,170.60,1,1,1,NULL,NULL,NULL,'',1),(159,3,NULL,4,4,'453а','','','','','','','',1,'',0,0,0,1579515869,1579515879,NULL,NULL,0,36.00,22,1,1,NULL,NULL,NULL,'',1),(160,3,NULL,4,4,'455','','','','','','','',1,'',0,0,0,1579515913,1579515924,NULL,NULL,0,36.00,22,1,1,NULL,NULL,NULL,'',1),(161,1,1,12,12,'12-26а','','','','','','','',1,'',0,0,0,1579515924,1579515936,NULL,NULL,0,55.20,1,1,1,NULL,NULL,NULL,'',1),(162,4,NULL,3,3,'311а','','','','','','','',1,'',0,0,0,1579515927,1579515945,NULL,NULL,0,21.90,16,1,1,NULL,NULL,NULL,'',1),(163,3,NULL,4,4,'458','','','','','','','',1,'',0,0,0,1579515962,1579515973,NULL,NULL,0,36.00,22,1,1,NULL,NULL,NULL,'',1),(164,1,1,12,12,'12-26б','','','','','','','',1,'',0,0,0,1579515963,1579515991,NULL,NULL,0,55.20,1,1,1,NULL,NULL,NULL,'',1),(165,4,NULL,3,3,'311б','','','','','','','',1,'',0,0,0,1579516004,1579516020,NULL,NULL,0,26.60,16,1,1,NULL,NULL,NULL,'',1),(166,3,NULL,4,4,'459','459-460','','','','','','',1,'',0,0,0,1579516010,1579516021,NULL,NULL,0,72.00,22,1,1,NULL,NULL,NULL,'',1),(167,1,1,13,13,'13-15','','','','','','','',1,'',0,0,0,1579516022,1579516097,NULL,NULL,0,24.00,1,1,1,NULL,NULL,NULL,'',1),(168,3,NULL,4,4,'461','','','','','','','',1,'',0,0,0,1579516046,1579516064,NULL,NULL,0,36.00,22,1,1,NULL,NULL,NULL,'',1),(169,1,1,13,13,'13-16','','','','','','','',1,'',0,0,0,1579516068,1579516081,NULL,NULL,0,24.00,1,1,1,NULL,NULL,NULL,'',1),(170,3,NULL,10,10,'1061а','','','','','','','',1,'',0,0,0,1579516101,1579516113,NULL,NULL,0,15.90,12,1,1,NULL,NULL,NULL,'',1),(171,1,1,13,13,'13-08','','','','','','','',1,'',0,0,0,1579516136,1579516147,NULL,NULL,0,20.00,1,1,1,NULL,NULL,NULL,'',1),(172,3,NULL,4,4,'462','','','','','','','',1,'',0,0,0,1579516141,1579516151,NULL,NULL,0,36.00,22,1,1,NULL,NULL,NULL,'',1),(173,4,NULL,3,3,'312','','','','','','','',1,'',0,0,0,1579516144,1579516167,NULL,NULL,0,27.70,16,1,1,NULL,NULL,NULL,'',1),(174,3,NULL,10,10,'1066','','','','','','','',1,'',0,0,0,1579516146,1579516155,NULL,NULL,0,22.60,12,1,1,NULL,NULL,NULL,'',1),(175,1,1,13,13,'13-07','','','','','','','',1,'',0,0,0,1579516181,1579516214,NULL,NULL,0,19.00,1,1,1,NULL,NULL,NULL,'',1),(176,3,NULL,4,4,'463','','','','','','','',1,'',0,0,0,1579516225,1579516236,NULL,NULL,0,36.00,22,1,1,NULL,NULL,NULL,'',1),(177,3,NULL,9,9,'910','','','','','','','',1,'',0,0,0,1579516231,1579516245,NULL,NULL,0,16.00,12,1,1,NULL,NULL,NULL,'',1),(178,4,NULL,3,3,'313','','','','','','','',1,'',0,0,0,1579516249,1579516264,NULL,NULL,0,18.80,16,1,1,NULL,NULL,NULL,'',1),(179,3,NULL,4,4,'465','','','','','','','',1,'',0,0,0,1579516261,1579516274,NULL,NULL,0,48.00,22,1,1,NULL,NULL,NULL,'',1),(180,3,NULL,9,9,'913','','','','','','','',1,'',0,0,0,1579516269,1579516278,NULL,NULL,0,16.00,12,1,1,NULL,NULL,NULL,'',1),(181,3,NULL,9,9,'914','','','','','','','',1,'',0,0,0,1579516313,1579516323,NULL,NULL,0,16.00,12,1,1,NULL,NULL,NULL,'',1),(182,3,NULL,5,5,'526','','','','','','','',1,'',0,0,0,1579516329,1579516459,NULL,NULL,0,16.00,23,1,1,NULL,NULL,NULL,'',1),(183,4,NULL,3,3,'314','','','','','','','',1,'',0,0,0,1579516344,1579516358,NULL,NULL,0,26.40,16,1,1,NULL,NULL,NULL,'',1),(184,3,NULL,9,9,'915','','','','','','','',1,'',0,0,0,1579516348,1579516359,NULL,NULL,0,16.80,12,1,1,NULL,NULL,NULL,'',1),(185,3,NULL,5,5,'527','','','','','','','',1,'',0,0,0,1579516372,1579516384,NULL,NULL,0,52.00,23,1,1,NULL,NULL,NULL,'',1),(186,3,NULL,9,9,'916','','','','','','','',1,'',0,0,0,1579516397,1579516407,NULL,NULL,0,15.70,12,1,1,NULL,NULL,NULL,'',1),(187,4,NULL,3,3,'315','','','','','','','',1,'',0,0,0,1579516405,1579516418,NULL,NULL,0,61.00,16,1,1,NULL,NULL,NULL,'',1),(188,7,NULL,4,4,'404','','','','','','','',1,'',0,0,0,1579516413,1579516438,NULL,NULL,0,42.70,1,1,1,NULL,NULL,NULL,'',1),(189,3,NULL,5,5,'546а','','','','','','','',1,'',0,0,0,1579516423,1579516436,NULL,NULL,0,51.00,23,1,1,NULL,NULL,NULL,'',1),(190,3,NULL,9,9,'917','','','','','','','',1,'',0,0,0,1579516432,1579516442,NULL,NULL,0,16.90,12,1,1,NULL,NULL,NULL,'',1),(191,4,NULL,3,3,'348','','','','','','','',1,'',0,0,0,1579516464,1579516480,NULL,NULL,0,61.00,16,1,1,NULL,NULL,NULL,'',1),(192,3,NULL,9,9,'917а','','','','','','','',1,'',0,0,0,1579516476,1579516488,NULL,NULL,0,16.00,12,1,1,NULL,NULL,NULL,'',1),(193,3,NULL,9,9,'918','','','','','','','',1,'',0,0,0,1579516515,1579516528,NULL,NULL,0,16.10,12,1,1,NULL,NULL,NULL,'',1),(194,3,NULL,9,9,'919','','','','','','','',1,'',0,0,0,1579516558,1579516566,NULL,NULL,0,16.60,12,1,1,NULL,NULL,NULL,'',1),(195,7,NULL,4,4,'405','','','','','','','',1,'',0,0,0,1579516561,1579516572,NULL,NULL,0,43.10,1,1,1,NULL,NULL,NULL,'',1),(196,4,NULL,3,3,'319','','','','','','','',1,'',0,0,0,1579516577,1579516592,NULL,NULL,0,50.20,16,1,1,NULL,NULL,NULL,'',1),(197,3,NULL,9,9,'920','','','','','','','',1,'',0,0,0,1579516591,1579516600,NULL,NULL,0,16.10,12,1,1,NULL,NULL,NULL,'',1),(198,7,NULL,4,4,'406','','','','','','','',1,'',0,0,0,1579516609,1579516642,NULL,NULL,0,43.10,1,1,1,NULL,NULL,NULL,'',1),(199,3,NULL,9,9,'921','','','','','','','',1,'',0,0,0,1579516632,1579516643,NULL,NULL,0,16.40,12,1,1,NULL,NULL,NULL,'',1),(200,4,NULL,3,3,'320','','','','','','','',1,'',0,0,0,1579516652,1579516666,NULL,NULL,0,53.20,16,1,1,NULL,NULL,NULL,'',1),(201,3,NULL,9,9,'922','','','','','','','',1,'',0,0,0,1579516662,1579516673,NULL,NULL,0,0.00,12,1,1,NULL,NULL,NULL,'',1),(202,7,NULL,4,4,'407','','','','','','','',1,'',0,0,0,1579516674,1579516688,NULL,NULL,0,42.70,1,1,1,NULL,NULL,NULL,'',1),(203,3,NULL,9,9,'923','','','','','','','',1,'',0,0,0,1579516705,1579516719,NULL,NULL,0,16.40,12,1,1,NULL,NULL,NULL,'',1),(204,3,NULL,2,2,'222','','','','','','','',1,'',0,0,0,1579516712,1579774927,NULL,NULL,0,96.00,26,1,1,NULL,NULL,NULL,'',1),(205,4,NULL,3,3,'321','','','','','','','',1,'',0,0,0,1579516718,1579516742,NULL,NULL,0,65.80,16,1,1,NULL,NULL,NULL,'',1),(206,7,NULL,4,4,'409','','','','','','','',1,'',0,0,0,1579516723,1579516744,NULL,NULL,0,34.00,1,1,1,NULL,NULL,NULL,'',1),(207,3,NULL,2,2,'227','','','','','','','',1,'',0,0,0,1579516748,1579774975,NULL,NULL,0,41.00,26,1,1,NULL,NULL,NULL,'',1),(208,3,NULL,9,9,'924','','','','','','','',1,'',0,0,0,1579516749,1579516762,NULL,NULL,0,16.00,12,1,1,NULL,NULL,NULL,'',1),(209,7,NULL,4,4,'410','','','','','','','',1,'',0,0,0,1579516787,1579516809,NULL,NULL,0,35.50,1,1,1,NULL,NULL,NULL,'',1),(210,3,NULL,9,9,'925','','','','','','','',1,'',0,0,0,1579516790,1579516802,NULL,NULL,0,16.70,12,1,1,NULL,NULL,NULL,'',1),(211,3,NULL,9,9,'926','','','','','','','',1,'',0,0,0,1579516825,1579516835,NULL,NULL,0,15.90,12,1,1,NULL,NULL,NULL,'',1),(212,7,NULL,4,4,'413','','','','','','','',1,'',0,0,0,1579516840,1579516854,NULL,NULL,0,70.30,1,1,1,NULL,NULL,NULL,'',1),(213,3,NULL,9,9,'928','','','','','','','',1,'',0,0,0,1579516861,1579516874,NULL,NULL,0,16.00,12,1,1,NULL,NULL,NULL,'',1),(214,7,NULL,4,4,'414','','','','','','','',1,'',0,0,0,1579516903,1579516912,NULL,NULL,0,28.00,1,1,1,NULL,NULL,NULL,'',1),(215,4,NULL,3,3,'322','','','','','','','',1,'',0,0,0,1579516903,1579516917,NULL,NULL,0,40.50,16,1,1,NULL,NULL,NULL,'',1),(216,3,NULL,9,9,'930','','','','','','','',1,'',0,0,0,1579516904,1579516915,NULL,NULL,0,16.90,12,1,1,NULL,NULL,NULL,'',1),(217,7,NULL,4,4,'416','','','','','','','',1,'',0,0,0,1579516942,1579516957,NULL,NULL,0,34.70,1,1,1,NULL,NULL,NULL,'',1),(218,3,NULL,9,9,'931','','','','','','','',1,'',0,0,0,1579516947,1579516958,NULL,NULL,0,16.20,12,1,1,NULL,NULL,NULL,'',1),(219,4,NULL,3,3,'323','','','','','','','',1,'',0,0,0,1579516965,1579516979,NULL,NULL,0,57.20,16,1,1,NULL,NULL,NULL,'',1),(220,3,NULL,9,9,'934','','','','','','','',1,'',0,0,0,1579516985,1579516996,NULL,NULL,0,16.40,12,1,1,NULL,NULL,NULL,'',1),(221,7,NULL,4,4,'424','','','','','','','',1,'',0,0,0,1579517017,1579517026,NULL,NULL,0,34.40,1,1,1,NULL,NULL,NULL,'',1),(222,3,NULL,9,9,'936','','','','','','','',1,'',0,0,0,1579517021,1579517037,NULL,NULL,0,16.10,12,1,1,NULL,NULL,NULL,'',1),(223,7,NULL,4,4,'425','','','','','','','',1,'',0,0,0,1579517070,1579517092,NULL,NULL,0,33.60,1,1,1,NULL,NULL,NULL,'',1),(224,3,NULL,9,9,'938','','','','','','','',1,'',0,0,0,1579517070,1579517090,NULL,NULL,0,16.10,12,1,1,NULL,NULL,NULL,'',1),(225,7,NULL,4,4,'426','','','','','','','',1,'',0,0,0,1579517120,1579517175,NULL,NULL,1,30.80,1,1,1,NULL,NULL,NULL,'',1),(226,4,NULL,3,3,'324а','','','','','','','',1,'',0,0,0,1579517224,1579605281,NULL,NULL,0,41.30,16,1,1,NULL,NULL,NULL,'',1),(227,7,NULL,4,4,'428','','','','','','','',1,'',0,0,0,1579517232,1579517249,NULL,NULL,0,78.50,1,1,1,NULL,NULL,NULL,'',1),(228,7,NULL,4,4,'429','','','','','','','',1,'',0,0,0,1579517282,1579517302,NULL,NULL,0,48.40,1,1,1,NULL,NULL,NULL,'',1),(229,3,NULL,2,2,'251','','','','','','','',1,'',0,0,0,1579517289,1579517309,NULL,NULL,0,66.60,26,1,1,NULL,NULL,NULL,'',1),(230,3,NULL,9,9,'939а','','','','','','','',1,'',0,0,0,1579517328,1579517339,NULL,NULL,0,16.00,12,1,1,NULL,NULL,NULL,'',1),(231,7,NULL,4,4,'433','','','','','','','',1,'',0,0,0,1579517354,1579517366,NULL,NULL,0,34.00,1,1,1,NULL,NULL,NULL,'',1),(232,4,NULL,3,3,'325','','','','','','','',1,'',0,0,0,1579517355,1579517376,NULL,NULL,0,29.60,16,1,1,NULL,NULL,NULL,'',1),(233,3,NULL,1,1,'П-10','','','','','','','',1,'',0,0,0,1579517358,1579517368,NULL,NULL,0,130.00,26,1,1,NULL,NULL,NULL,'',1),(234,3,NULL,9,9,'972а','','','','','','','',1,'',0,0,0,1579517370,1579517383,NULL,NULL,0,15.90,12,1,1,NULL,NULL,NULL,'',1),(235,3,NULL,6,6,'633','','','','','','','',1,'',0,0,0,1579517409,1579775000,NULL,NULL,0,16.00,26,1,1,NULL,NULL,NULL,'',1),(236,3,NULL,8,8,'807','','','','','','','',1,'',0,0,0,1579517415,1579517425,NULL,NULL,0,17.00,12,1,1,NULL,NULL,NULL,'',1),(237,4,NULL,3,3,'326','','','','','','','',1,'',0,0,0,1579517428,1579517447,NULL,NULL,0,50.50,16,1,1,NULL,NULL,NULL,'',1),(238,7,NULL,4,4,'434','','','','','','','',1,'',0,0,0,1579517459,1579517471,NULL,NULL,0,34.00,1,1,1,NULL,NULL,NULL,'',1),(239,3,NULL,8,8,'810а','','','','','','','',1,'',0,0,0,1579517459,1579517470,NULL,NULL,0,15.70,12,1,1,NULL,NULL,NULL,'',1),(240,3,NULL,6,6,'634','','','','','','','',1,'',0,0,0,1579517471,1579775017,NULL,NULL,0,16.00,26,1,1,NULL,NULL,NULL,'',1),(241,4,NULL,3,3,'328','','','','','','','',1,'',0,0,0,1579517485,1579517499,NULL,NULL,0,59.40,16,1,1,NULL,NULL,NULL,'',1),(242,7,NULL,4,4,'436','','','','','','','',1,'',0,0,0,1579517511,1579517522,NULL,NULL,0,34.40,1,1,1,NULL,NULL,NULL,'',1),(243,3,NULL,8,8,'812','','','','','','','',1,'',0,0,0,1579517511,1579517524,NULL,NULL,0,16.60,12,1,1,NULL,NULL,NULL,'',1),(244,3,NULL,6,6,'635','','','','','','','',1,'',0,0,0,1579517518,1579775035,NULL,NULL,0,16.00,26,1,1,NULL,NULL,NULL,'',1),(245,3,NULL,6,6,'638','','','','','','','',1,'',0,0,0,1579517537,1579775054,NULL,NULL,0,16.00,26,1,1,NULL,NULL,NULL,'',1),(246,4,NULL,3,3,'329','','','','','','','',1,'',0,0,0,1579517542,1579517560,NULL,NULL,0,22.70,16,1,1,NULL,NULL,NULL,'',1),(247,3,NULL,8,8,'813','','','','','','','',1,'',0,0,0,1579517557,1579517565,NULL,NULL,0,16.90,12,1,1,NULL,NULL,NULL,'',1),(248,3,NULL,6,6,'639','','','','','','','',1,'',0,0,0,1579517558,1579775069,NULL,NULL,0,16.00,26,1,1,NULL,NULL,NULL,'',1),(249,7,NULL,4,4,'437','','','','','','','',1,'',0,0,0,1579517580,1579517595,NULL,NULL,0,29.00,1,1,1,NULL,NULL,NULL,'',1),(250,3,NULL,8,8,'814','','','','','','','',1,'',0,0,0,1579517594,1579517605,NULL,NULL,0,17.30,12,1,1,NULL,NULL,NULL,'',1),(251,4,NULL,3,3,'331','','','','','','','',1,'',0,0,0,1579517595,1579517610,NULL,NULL,0,63.90,16,1,1,NULL,NULL,NULL,'',1),(252,3,NULL,6,6,'656','','','','','','','',1,'',0,0,0,1579517604,1579517615,NULL,NULL,0,34.00,26,1,1,NULL,NULL,NULL,'',1),(253,7,NULL,4,4,'438','','','','','','','',1,'',0,0,0,1579517630,1579517642,NULL,NULL,0,34.00,1,1,1,NULL,NULL,NULL,'',1),(254,3,NULL,8,8,'815','','','','','','','',1,'',0,0,0,1579517635,1579517650,NULL,NULL,0,16.10,12,1,1,NULL,NULL,NULL,'',1),(255,3,NULL,6,6,'657','','','','','','','',1,'',0,0,0,1579517645,1579517655,NULL,NULL,0,35.00,26,1,1,NULL,NULL,NULL,'',1),(256,4,NULL,3,3,'333','','','','','','','',1,'',0,0,0,1579517653,1579517675,NULL,NULL,0,53.30,16,1,1,NULL,NULL,NULL,'',1),(257,3,NULL,8,8,'816','','','','','','','',1,'',0,0,0,1579517681,1579517692,NULL,NULL,0,16.50,12,1,1,NULL,NULL,NULL,'',1),(258,7,NULL,4,4,'439','','','','','','','',1,'',0,0,0,1579517693,1579517704,NULL,NULL,0,35.00,1,1,1,NULL,NULL,NULL,'',1),(259,3,NULL,6,6,'658','','','','','','','',1,'',0,0,0,1579517705,1579517714,NULL,NULL,0,34.00,26,1,1,NULL,NULL,NULL,'',1),(260,4,NULL,3,3,'339','','','','','','','',1,'',0,0,0,1579517714,1579517730,NULL,NULL,0,18.20,16,1,1,NULL,NULL,NULL,'',1),(261,3,NULL,8,8,'817','','','','','','','',1,'',0,0,0,1579517726,1579517735,NULL,NULL,0,17.00,12,1,1,NULL,NULL,NULL,'',1),(262,7,NULL,4,4,'447','','','','','','','',1,'',0,0,0,1579517745,1579517755,NULL,NULL,0,43.20,1,1,1,NULL,NULL,NULL,'',1),(263,3,NULL,8,8,'818','','','','','','','',1,'',0,0,0,1579517760,1579517770,NULL,NULL,0,17.10,12,1,1,NULL,NULL,NULL,'',1),(264,3,NULL,6,6,'659','','','','','','','',1,'',0,0,0,1579517762,1579517772,NULL,NULL,0,35.00,26,1,1,NULL,NULL,NULL,'',1),(265,7,NULL,4,4,'448','','','','','','','',1,'',0,0,0,1579517774,1579517785,NULL,NULL,0,43.20,1,1,1,NULL,NULL,NULL,'',1),(266,3,NULL,6,6,'662','','','','','','','',1,'',0,0,0,1579517792,1579517804,NULL,NULL,0,35.00,26,1,1,NULL,NULL,NULL,'',1),(267,7,NULL,4,4,'449','','','','','','','',1,'',0,0,0,1579517804,1579517814,NULL,NULL,0,42.20,1,1,1,NULL,NULL,NULL,'',1),(268,3,NULL,8,8,'819','','','','','','','',1,'',0,0,0,1579517808,1579517818,NULL,NULL,0,17.00,12,1,1,NULL,NULL,NULL,'',1),(269,7,NULL,4,4,'450','','','','','','','',1,'',0,0,0,1579517836,1579517846,NULL,NULL,0,34.00,1,1,1,NULL,NULL,NULL,'',1),(270,3,NULL,6,6,'665','','','','','','','',1,'',0,0,0,1579517837,1579775092,NULL,NULL,0,34.00,26,1,1,NULL,NULL,NULL,'',1),(271,3,NULL,8,8,'820','','','','','','','',1,'',0,0,0,1579517844,1579517860,NULL,NULL,0,17.80,12,1,1,NULL,NULL,NULL,'',1),(272,7,NULL,4,4,'454','','','','','','','',1,'',0,0,0,1579517869,1579517881,NULL,NULL,0,34.30,1,1,1,NULL,NULL,NULL,'',1),(273,7,NULL,4,4,'463','','','','','','','',1,'',0,0,0,1579517901,1579517911,NULL,NULL,0,34.20,1,1,1,NULL,NULL,NULL,'',1),(274,7,NULL,4,4,'464','','','','','','','',1,'',0,0,0,1579517934,1579517942,NULL,NULL,0,34.20,1,1,1,NULL,NULL,NULL,'',1),(275,3,NULL,8,8,'821','','','','','','','',1,'',0,0,0,1579517953,1579517964,NULL,NULL,0,15.70,12,1,1,NULL,NULL,NULL,'',1),(276,7,NULL,4,4,'465','','','','','','','',1,'',0,0,0,1579517962,1579517972,NULL,NULL,0,34.20,1,1,1,NULL,NULL,NULL,'',1),(277,4,NULL,1,1,'202а','','','','','','','',1,'',0,0,0,1579517979,1579517996,NULL,NULL,0,41.90,16,1,1,NULL,NULL,NULL,'',1),(278,7,NULL,4,4,'467','','','','','','','',1,'',0,0,0,1579517993,1579518003,NULL,NULL,0,34.30,1,1,1,NULL,NULL,NULL,'',1),(279,3,NULL,8,8,'824','','','','','','','',1,'',0,0,0,1579517997,1579518082,NULL,NULL,0,16.30,12,1,1,NULL,NULL,NULL,'',1),(280,7,NULL,4,4,'468','','','','','','','',1,'',0,0,0,1579518025,1579518049,NULL,NULL,1,34.50,1,1,1,NULL,NULL,NULL,'',1),(281,7,NULL,4,4,'469','','','','','','','',1,'',0,0,0,1579518074,1579518083,NULL,NULL,0,34.10,1,1,1,NULL,NULL,NULL,'',1),(282,4,NULL,2,2,'203','','','','','','','',1,'',0,0,0,1579518082,1579518096,NULL,NULL,0,45.30,16,1,1,NULL,NULL,NULL,'',1),(283,3,NULL,8,8,'859а','','','','','','','',1,'',0,0,0,1579518106,1579518115,NULL,NULL,0,15.70,12,1,1,NULL,NULL,NULL,'',1),(284,7,NULL,4,4,'473','','','','','','','',1,'',0,0,0,1579518131,1579518159,NULL,NULL,0,34.40,1,1,1,NULL,NULL,NULL,'',1),(285,4,NULL,2,2,'205','','','','','','','',1,'',0,0,0,1579518134,1579518147,NULL,NULL,0,41.40,16,1,1,NULL,NULL,NULL,'',1),(286,3,NULL,8,8,'860','','','','','','','',1,'',0,0,0,1579518157,1579518171,NULL,NULL,0,35.10,12,1,1,NULL,NULL,NULL,'',1),(287,4,NULL,2,2,'214','','','','','','','',1,'',0,0,0,1579518189,1579518203,NULL,NULL,0,55.10,16,1,1,NULL,NULL,NULL,'',1),(288,3,NULL,9,9,'950','','','','','','','',1,'',0,0,0,1579518201,1579518213,NULL,NULL,0,33.70,12,1,1,NULL,NULL,NULL,'',1),(289,7,NULL,4,4,'474','','','','','','','',1,'',0,0,0,1579518204,1579518218,NULL,NULL,0,34.40,1,1,1,NULL,NULL,NULL,'',1),(290,3,NULL,9,9,'951','','','','','','','',1,'',0,0,0,1579518240,1579518252,NULL,NULL,0,33.50,12,1,1,NULL,NULL,NULL,'',1),(291,7,NULL,4,4,'411','','','','','','','',1,'',0,0,0,1579518243,1579518252,NULL,NULL,0,25.00,1,1,1,NULL,NULL,NULL,'',1),(292,4,NULL,2,2,'215','','','','','','','',1,'',0,0,0,1579518244,1579518259,NULL,NULL,0,51.80,16,1,1,NULL,NULL,NULL,'',1),(293,9,NULL,3,3,'309','','','','','','','',1,'',0,0,0,1579518272,1579518376,NULL,NULL,0,40.40,24,1,1,NULL,NULL,NULL,'',1),(294,7,NULL,4,4,'470а','','','','','','','',1,'',0,0,0,1579518280,1579518290,NULL,NULL,0,16.70,1,1,1,NULL,NULL,NULL,'',1),(295,3,NULL,10,10,'1063','','','','','','','',1,'',0,0,0,1579518292,1579518304,NULL,NULL,0,33.90,12,1,1,NULL,NULL,NULL,'',1),(296,7,NULL,4,4,'462','','','','','','','',1,'',0,0,0,1579518311,1579518319,NULL,NULL,0,15.00,1,1,1,NULL,NULL,NULL,'',1),(297,9,NULL,4,4,'401','','','','','','','',1,'',0,0,0,1579518343,1579518356,NULL,NULL,0,42.00,24,1,1,NULL,NULL,NULL,'',1),(298,7,NULL,4,4,'445','','','','','','','',1,'',0,0,0,1579518344,1579518602,NULL,NULL,0,43.40,1,1,1,NULL,NULL,NULL,'',1),(299,7,NULL,4,4,'444','','','','','','','',1,'',0,0,0,1579518401,1579518553,NULL,NULL,0,43.40,1,1,1,NULL,NULL,NULL,'',1),(300,9,NULL,4,4,'409','','','','','','','',1,'',0,0,0,1579518405,1579518417,NULL,NULL,0,50.00,24,1,1,NULL,NULL,NULL,'',1),(301,4,NULL,2,2,'217','','','','','','','',1,'',0,0,0,1579518417,1579518436,NULL,NULL,0,67.40,16,1,1,NULL,NULL,NULL,'',1),(302,7,NULL,4,4,'446','','','','','','','',1,'',0,0,0,1579518440,1579518449,NULL,NULL,0,43.40,1,1,1,NULL,NULL,NULL,'',1),(303,9,NULL,4,4,'410','','','','','','','',1,'',0,0,0,1579518456,1579518471,NULL,NULL,0,50.00,24,1,1,NULL,NULL,NULL,'',1),(304,7,NULL,4,4,'490','','','','','','','',1,'',0,0,0,1579518470,1579518526,NULL,NULL,1,16.90,1,1,1,NULL,NULL,NULL,'',1),(305,4,NULL,2,2,'219','','','','','','','',1,'',0,0,0,1579518476,1579518492,NULL,NULL,0,58.40,16,1,1,NULL,NULL,NULL,'',1),(306,3,NULL,10,10,'1043','','','','','','','',1,'',0,0,1,1579518477,1579518477,NULL,NULL,1,51.10,12,1,1,NULL,NULL,NULL,'',1),(307,9,NULL,4,4,'416','','','','','','','',1,'',0,0,0,1579518505,1579518519,NULL,NULL,0,58.50,24,1,1,NULL,NULL,NULL,'',1),(308,4,NULL,2,2,'234','','','','','','','',1,'',0,0,0,1579518591,1579518608,NULL,NULL,0,26.20,16,1,1,NULL,NULL,NULL,'',1),(309,4,NULL,2,2,'207','','','','','','','',1,'',0,0,0,1579518663,1579518690,NULL,NULL,0,55.40,16,1,1,NULL,NULL,NULL,'',1),(310,4,NULL,2,2,'208','','','','','','','',1,'',0,0,0,1579518732,1579605166,NULL,NULL,0,26.70,16,1,1,NULL,NULL,NULL,'',1),(311,4,NULL,2,2,'209','','','','','','','',1,'',0,0,0,1579518856,1579518872,NULL,NULL,0,39.50,16,1,1,NULL,NULL,NULL,'',1),(312,4,NULL,2,2,'220','','','','','','','',1,'',0,0,0,1579518907,1579518921,NULL,NULL,0,44.80,16,1,1,NULL,NULL,NULL,'',1),(313,4,NULL,2,2,'221','','','','','','','',1,'',0,0,0,1579518956,1579518969,NULL,NULL,0,44.30,16,1,1,NULL,NULL,NULL,'',1),(314,4,NULL,2,2,'222','','','','','','','',1,'',0,0,0,1579519003,1579519013,NULL,NULL,0,42.70,16,1,1,NULL,NULL,NULL,'',1),(315,4,NULL,2,2,'224','','','','','','','',1,'',0,0,0,1579519049,1579519074,NULL,NULL,0,23.30,16,1,1,NULL,NULL,NULL,'',1),(316,4,NULL,2,2,'226','','','','','','','',1,'',0,0,0,1579519135,1579605205,NULL,NULL,0,115.60,16,1,1,NULL,NULL,NULL,'',1),(317,3,NULL,6,6,'613','','','','','','','',1,'',0,0,0,1579519176,1579519194,NULL,NULL,0,10.50,28,1,1,NULL,NULL,NULL,'',1),(318,4,NULL,2,2,'228','','','','','','','',1,'',0,0,0,1579519216,1579519237,NULL,NULL,0,23.40,16,1,1,NULL,NULL,NULL,'',1),(319,4,NULL,2,2,'229','','','','','','','',1,'',0,0,0,1579519288,1579519312,NULL,NULL,0,21.30,16,1,1,NULL,NULL,NULL,'',1),(320,5,NULL,1,1,'104','','','','','','','',1,'',0,0,0,1579519369,1579519379,NULL,NULL,0,92.40,17,1,1,NULL,NULL,NULL,'',1),(321,4,NULL,2,2,'230','','','','','','','',1,'',0,0,0,1579519375,1579605242,NULL,NULL,0,54.80,16,1,1,NULL,NULL,NULL,'',1),(322,5,NULL,2,2,'215','','','','','','','',1,'',0,0,0,1579519432,1579519443,NULL,NULL,0,92.20,17,1,1,NULL,NULL,NULL,'',1),(323,4,NULL,1,1,'101','','','','','','','',1,'',0,0,0,1579519551,1579519581,NULL,NULL,0,52.00,16,1,1,NULL,NULL,NULL,'',1),(324,5,NULL,2,2,'216','','','','','','','',1,'',0,0,0,1579519578,1579519592,NULL,NULL,0,82.60,17,1,1,NULL,NULL,NULL,'',1),(325,4,NULL,1,1,'101а','','','','','','','',1,'',0,0,0,1579519650,1579519668,NULL,NULL,0,56.00,16,1,1,NULL,NULL,NULL,'',1),(326,5,NULL,3,3,'301','','','','','','','',1,'',0,0,0,1579519676,1579519688,NULL,NULL,0,68.80,17,1,1,NULL,NULL,NULL,'',1),(327,4,NULL,1,1,'101б','','','','','','','',1,'',0,0,0,1579519713,1579519733,NULL,NULL,0,52.00,16,1,1,NULL,NULL,NULL,'',1),(328,5,NULL,3,3,'303','','','','','','','',1,'',0,0,0,1579519731,1579519740,NULL,NULL,0,105.80,17,1,1,NULL,NULL,NULL,'',1),(329,3,NULL,6,6,'616','','','','','','','',1,'',0,0,0,1579519756,1579519766,NULL,NULL,0,10.50,28,1,1,NULL,NULL,NULL,'',1),(330,5,NULL,3,3,'304','','','','','','','',1,'',0,0,0,1579519771,1579519786,NULL,NULL,0,25.50,17,1,1,NULL,NULL,NULL,'',1),(331,4,NULL,1,1,'101в','','','','','','','',1,'',0,0,0,1579519773,1579519794,NULL,NULL,0,75.10,16,1,1,NULL,NULL,NULL,'',1),(332,3,NULL,6,6,'617','','','','','','','',1,'',0,0,0,1579519814,1579519826,NULL,NULL,0,10.50,28,1,1,NULL,NULL,NULL,'',1),(333,5,NULL,3,3,'305','','','','','','','',1,'',0,0,0,1579519826,1579519836,NULL,NULL,0,22.40,17,1,1,NULL,NULL,NULL,'',1),(334,4,NULL,1,1,'102','','','','','','','',1,'',0,0,0,1579519837,1579519856,NULL,NULL,0,95.70,16,1,1,NULL,NULL,NULL,'',1),(335,3,NULL,6,6,'618','','','','','','','',1,'',0,0,0,1579519854,1579519865,NULL,NULL,0,10.50,28,1,1,NULL,NULL,NULL,'',1),(336,5,NULL,3,3,'306','','','','','','','',1,'',0,0,0,1579519859,1579519874,NULL,NULL,0,24.00,17,1,1,NULL,NULL,NULL,'',1),(337,5,NULL,3,3,'307','','','','','','','',1,'',0,0,0,1579519897,1579519908,NULL,NULL,0,24.10,17,1,1,NULL,NULL,NULL,'',1),(338,4,NULL,1,1,'103','','','','','','','',1,'',0,0,0,1579519941,1579519962,NULL,NULL,0,101.30,16,1,1,NULL,NULL,NULL,'',1),(339,5,NULL,3,3,'308','','','','','','','',1,'',0,0,0,1579519963,1579519974,NULL,NULL,0,24.10,17,1,1,NULL,NULL,NULL,'',1),(340,3,NULL,6,6,'645','','','','','','','',1,'',0,0,0,1579519987,1579519996,NULL,NULL,0,12.00,28,1,1,NULL,NULL,NULL,'',1),(341,5,NULL,3,3,'310','','','','','','','',1,'',0,0,0,1579520002,1579520015,NULL,NULL,0,124.40,17,1,1,NULL,NULL,NULL,'',1),(342,4,NULL,1,1,'104','','','','','','','',1,'',0,0,0,1579520005,1579520030,NULL,NULL,0,45.20,16,1,1,NULL,NULL,NULL,'',1),(343,3,NULL,6,6,'646','646-647','','','','','','',1,'',0,0,0,1579520037,1579520046,NULL,NULL,0,38.60,28,1,1,NULL,NULL,NULL,'',1),(344,5,NULL,3,3,'313','','','','','','','',1,'',0,0,0,1579520040,1579520049,NULL,NULL,0,29.40,17,1,1,NULL,NULL,NULL,'',1),(345,5,NULL,4,4,'401','','','','','','','',1,'',0,0,0,1579520092,1579520107,NULL,NULL,0,71.30,17,1,1,NULL,NULL,NULL,'',1),(346,4,NULL,1,1,'106','','','','','','','',1,'',0,0,0,1579520103,1579520130,NULL,NULL,0,18.80,16,1,1,NULL,NULL,NULL,'',1),(347,3,NULL,6,6,'651','651-652','','','','','','',1,'',0,0,0,1579520132,1579520143,NULL,NULL,0,47.50,28,1,1,NULL,NULL,NULL,'',1),(348,5,NULL,4,4,'403','','','','','','','',1,'',0,0,0,1579520144,1579520155,NULL,NULL,0,103.70,17,1,1,NULL,NULL,NULL,'',1),(349,3,NULL,6,6,'653','','','','','','','',1,'',0,0,0,1579520169,1579520178,NULL,NULL,0,18.60,28,1,1,NULL,NULL,NULL,'',1),(350,4,NULL,1,1,'109а','','','','','','','',1,'',0,0,0,1579520174,1579520192,NULL,NULL,0,85.00,16,1,1,NULL,NULL,NULL,'',1),(351,5,NULL,4,4,'404','','','','','','','',1,'',0,0,0,1579520189,1579520201,NULL,NULL,0,49.70,17,1,1,NULL,NULL,NULL,'',1),(352,3,NULL,6,6,'654','','','','','','','',1,'',0,0,0,1579520219,1579520227,NULL,NULL,0,18.60,28,1,1,NULL,NULL,NULL,'',1),(353,3,NULL,6,6,'666','666-667','','','','','','',1,'',0,0,0,1579520264,1579520274,NULL,NULL,0,24.00,28,1,1,NULL,NULL,NULL,'',1),(354,4,NULL,1,1,'109б','','','','','','','',1,'',0,0,0,1579520265,1579520282,NULL,NULL,0,60.30,16,1,1,NULL,NULL,NULL,'',1),(355,3,NULL,6,6,'668','','','','','','','',1,'',0,0,0,1579520322,1579520337,NULL,NULL,1,24.00,28,1,1,NULL,NULL,NULL,'',1),(356,4,NULL,1,1,'116','','','','','','','',1,'',0,0,0,1579520333,1579520356,NULL,NULL,0,26.20,16,1,1,NULL,NULL,NULL,'',1),(357,3,NULL,6,6,'670','','','','','','','',1,'',0,0,0,1579520367,1579520380,NULL,NULL,0,24.00,28,1,1,NULL,NULL,NULL,'',1),(358,4,NULL,1,1,'117','','','','','','','',1,'',0,0,0,1579520393,1579520413,NULL,NULL,0,30.10,16,1,1,NULL,NULL,NULL,'',1),(359,3,NULL,6,6,'671','','','','','','','',1,'',0,0,0,1579520407,1579520422,NULL,NULL,0,24.00,28,1,1,NULL,NULL,NULL,'',1),(360,4,NULL,1,1,'119','','','','','','','',1,'',0,0,0,1579520455,1579520475,NULL,NULL,0,21.60,16,1,1,NULL,NULL,NULL,'',1),(361,4,NULL,1,1,'120','','','','','','','',1,'',0,0,0,1579520563,1579520586,NULL,NULL,0,30.40,16,1,1,NULL,NULL,NULL,'',1),(362,4,NULL,0,0,'003','','','','','','','',1,'',0,0,0,1579520715,1579520754,NULL,NULL,0,36.10,16,1,1,NULL,NULL,NULL,'',1),(363,5,NULL,4,4,'406','','','','','','','',1,'',0,0,0,1579520728,1579520746,NULL,NULL,0,54.80,17,1,1,NULL,NULL,NULL,'',1),(364,5,NULL,4,4,'407','','','','','','','',1,'',0,0,0,1579520776,1579520791,NULL,NULL,0,25.80,17,1,1,NULL,NULL,NULL,'',1),(365,4,NULL,0,0,'006','','','','','','','',1,'',0,0,0,1579520817,1579520904,NULL,NULL,1,38.10,16,1,1,NULL,NULL,NULL,'',1),(366,5,NULL,4,4,'408','','','','','','','',1,'',0,0,0,1579520819,1579520834,NULL,NULL,0,68.00,17,1,1,NULL,NULL,NULL,'',1),(367,5,NULL,4,4,'409','','','','','','','',1,'',0,0,0,1579520939,1579520957,NULL,NULL,0,65.30,17,1,1,NULL,NULL,NULL,'',1),(368,5,NULL,4,4,'410','','','','','','','',1,'',0,0,0,1579520986,1579521000,NULL,NULL,0,32.20,17,1,1,NULL,NULL,NULL,'',1),(369,5,NULL,4,4,'411','','','','','','','',1,'',0,0,0,1579521026,1579521043,NULL,NULL,0,57.00,17,1,1,NULL,NULL,NULL,'',1),(370,4,NULL,0,0,'010','','','','','','','',1,'',0,0,0,1579521063,1579521081,NULL,NULL,0,37.20,16,1,1,NULL,NULL,NULL,'',1),(371,4,NULL,0,0,'011','','','','','','','',1,'',0,0,0,1579521137,1579521162,NULL,NULL,0,52.50,16,1,1,NULL,NULL,NULL,'',1),(372,11,NULL,1,1,'2.1.08','','','','','','','',1,'',0,0,0,1579521410,1579521420,NULL,NULL,0,31.40,17,1,1,NULL,NULL,NULL,'',1),(373,11,NULL,1,1,'2.1.11','','','','','','','',1,'',0,0,0,1579521457,1579521469,NULL,NULL,0,28.60,17,1,1,NULL,NULL,NULL,'',1),(374,11,NULL,1,1,'2.1.12','','','','','','','',1,'',0,0,0,1579521513,1579521525,NULL,NULL,0,27.50,17,1,1,NULL,NULL,NULL,'',1),(375,6,NULL,1,1,'128','','','','','','','',1,'',0,0,0,1579521526,1579521550,NULL,NULL,0,147.00,18,1,1,NULL,NULL,NULL,'',1),(376,11,NULL,2,2,'2.2.01','','','','','','','',1,'',0,0,0,1579521563,1579521572,NULL,NULL,0,29.60,17,1,1,NULL,NULL,NULL,'',1),(377,11,NULL,2,2,'2.2.07','БП','','','','','','',1,'',0,0,0,1579521631,1579521666,NULL,NULL,0,178.50,17,1,1,NULL,NULL,NULL,'',1),(378,6,NULL,1,1,'167','','','','','','','',1,'',0,0,0,1579521670,1579521686,NULL,NULL,0,96.00,18,1,1,NULL,NULL,NULL,'',1),(379,6,NULL,1,1,'149','','','','','','','',1,'',0,0,0,1579521898,1579521916,NULL,NULL,0,70.00,18,1,1,NULL,NULL,NULL,'',1),(380,6,NULL,1,1,'151','','','','','','','',1,'',0,0,0,1579522029,1579522251,NULL,NULL,0,82.50,18,1,1,NULL,NULL,NULL,'',1),(381,11,NULL,2,2,'2.2.08.3','','','','','','','',1,'',0,0,0,1579522072,1579522089,NULL,NULL,0,52.00,17,1,1,NULL,NULL,NULL,'',1),(382,11,NULL,3,3,'2.3.04','','','','','','','',1,'',0,0,0,1579522126,1579522142,NULL,NULL,0,31.00,17,1,1,NULL,NULL,NULL,'',1),(383,11,NULL,3,3,'2.3.13','','','','','','','',1,'',0,0,0,1579522223,1579522238,NULL,NULL,0,36.10,666,1,1,NULL,NULL,NULL,'',1),(384,6,NULL,1,1,'113','','','','','','','',1,'',0,0,0,1579522321,1579605351,NULL,NULL,0,22.50,18,1,1,NULL,NULL,NULL,'',1),(385,11,NULL,3,3,'2.3.15','','','','','','','',1,'',0,0,0,1579522321,1579522338,NULL,NULL,0,32.40,17,1,1,NULL,NULL,NULL,'',1),(386,11,NULL,3,3,'2.3.16','','','','','','','',1,'',0,0,0,1579522400,1579522414,NULL,NULL,0,44.80,17,1,1,NULL,NULL,NULL,'',1),(387,6,NULL,1,1,'155','','','','','','','',1,'',0,0,0,1579522463,1579605398,NULL,NULL,0,24.40,18,1,1,NULL,NULL,NULL,'',1),(388,6,NULL,1,1,'160','','','','','','','',1,'',0,0,0,1579522518,1579605415,NULL,NULL,0,17.20,18,1,1,NULL,NULL,NULL,'',1),(389,10,NULL,1,1,'1.30','','','','','','','',1,'',0,0,1,1579522535,1579522535,NULL,NULL,1,84.00,17,1,1,NULL,NULL,NULL,'',1),(390,6,NULL,1,1,'177','','','','','','','',1,'',0,0,0,1579522593,1579605432,NULL,NULL,0,13.90,18,1,1,NULL,NULL,NULL,'',1),(391,6,NULL,1,1,'178','','','','','','','',1,'',0,0,0,1579522666,1579605449,NULL,NULL,0,13.50,18,1,1,NULL,NULL,NULL,'',1),(392,3,NULL,10,10,'1037','','','','','','','',1,'',0,0,0,1579522730,1579522742,NULL,NULL,0,16.60,12,1,1,NULL,NULL,NULL,'',1),(393,6,NULL,1,1,'179','','','','','','','',1,'',0,0,0,1579522780,1579605466,NULL,NULL,0,12.68,18,1,1,NULL,NULL,NULL,'',1),(394,10,NULL,1,1,'1.31','','','','','','','',1,'',0,0,0,1579522826,1579522842,NULL,NULL,0,77.20,17,1,1,NULL,NULL,NULL,'',1),(395,10,NULL,1,1,'1.32','','','','','','','',1,'',0,0,0,1579522864,1579522874,NULL,NULL,0,92.10,17,1,1,NULL,NULL,NULL,'',1),(396,6,NULL,2,2,'228','','','','','','','',1,'',0,0,0,1579522982,1579523023,NULL,NULL,0,60.00,18,1,1,NULL,NULL,NULL,'',1),(397,6,NULL,2,2,'229','','','','','','','',1,'',0,0,0,1579523139,1579523158,NULL,NULL,0,74.00,18,1,1,NULL,NULL,NULL,'',1),(398,6,NULL,2,2,'235','','','','','','','',1,'',0,0,0,1579523208,1579605961,NULL,NULL,0,14.40,18,1,1,NULL,NULL,NULL,'',1),(399,3,NULL,5,5,'511','','','','','','','',1,'',0,0,0,1579523225,1579523244,NULL,NULL,0,16.60,33,1,1,NULL,NULL,NULL,'',1),(400,6,NULL,2,2,'236','','','','','','','',1,'',0,0,0,1579523277,1579523318,NULL,NULL,0,60.00,18,1,1,NULL,NULL,NULL,'',1),(401,3,NULL,5,5,'512','','','','','','','',1,'',0,0,0,1579523282,1579523291,NULL,NULL,0,16.30,33,1,1,NULL,NULL,NULL,'',1),(402,3,NULL,5,5,'513','','','','','','','',1,'',0,0,0,1579523316,1579523328,NULL,NULL,0,34.80,33,1,1,NULL,NULL,NULL,'',1),(403,3,NULL,5,5,'514','','','','','','','',1,'',0,0,0,1579523404,1579523417,NULL,NULL,0,51.50,33,1,1,NULL,NULL,NULL,'',1),(404,3,NULL,5,5,'516','','','','','','','',1,'',0,0,0,1579523457,1579523467,NULL,NULL,0,33.40,33,1,1,NULL,NULL,NULL,'',1),(405,3,NULL,5,5,'518','','','','','','','',1,'',0,0,0,1579523505,1579523515,NULL,NULL,0,33.90,33,1,1,NULL,NULL,NULL,'',1),(406,6,NULL,3,3,'303','','','','','','','',1,'',0,0,0,1579523515,1579605989,NULL,NULL,0,20.00,18,1,1,NULL,NULL,NULL,'',1),(407,3,NULL,5,5,'520','','','','','','','',1,'',0,0,0,1579523543,1579523551,NULL,NULL,0,33.10,33,1,1,NULL,NULL,NULL,'',1),(408,3,NULL,5,5,'524','','','','','','','',1,'',0,0,0,1579523594,1579681954,NULL,NULL,0,32.70,33,1,1,NULL,NULL,NULL,'',1),(409,6,NULL,3,3,'306','','','','','','','',1,'',0,0,0,1579523595,1579606014,NULL,NULL,0,19.00,18,1,1,NULL,NULL,NULL,'',1),(410,6,NULL,3,3,'307','','','','','','','',1,'',0,0,0,1579523657,1579606029,NULL,NULL,0,35.00,18,1,1,NULL,NULL,NULL,'',1),(411,6,NULL,3,3,'307а','','','','','','','',1,'',0,0,0,1579523746,1579606047,NULL,NULL,0,3.00,18,1,1,NULL,NULL,NULL,'',1),(412,6,NULL,3,3,'309','','','','','','','',1,'',0,0,0,1579523812,1579606065,NULL,NULL,0,30.50,18,1,1,NULL,NULL,NULL,'',1),(413,3,NULL,5,5,'548','','','','','','','',1,'',0,0,0,1579523838,1579681975,NULL,NULL,0,17.20,33,1,1,NULL,NULL,NULL,'',1),(414,3,NULL,5,5,'549','','','','','','','',1,'',0,0,0,1579523875,1579523892,NULL,NULL,0,34.90,33,1,1,NULL,NULL,NULL,'',1),(415,6,NULL,3,3,'310','','','','','','','',1,'',0,0,0,1579523878,1579606082,NULL,NULL,0,19.00,18,1,1,NULL,NULL,NULL,'',1),(416,6,NULL,3,3,'311','','','','','','','',1,'',0,0,0,1579523981,1579606101,NULL,NULL,1,43.00,18,1,1,NULL,NULL,NULL,'',1),(417,3,NULL,5,5,'550','','','','','','','',1,'',0,0,0,1579524028,1579524047,NULL,NULL,0,85.90,33,1,1,NULL,NULL,NULL,'',1),(418,6,NULL,3,3,'313','','','','','','','',1,'',0,0,0,1579524104,1579606150,NULL,NULL,0,27.50,18,1,1,NULL,NULL,NULL,'',1),(419,3,NULL,5,5,'551','','','','','','','',1,'',0,0,0,1579524117,1579524129,NULL,NULL,0,76.80,33,1,1,NULL,NULL,NULL,'',1),(420,3,NULL,5,5,'551а','','','','','','','',1,'',0,0,0,1579524161,1579524174,NULL,NULL,0,16.50,33,1,1,NULL,NULL,NULL,'',1),(421,6,NULL,3,3,'315','','','','','','','',1,'',0,0,0,1579524206,1579606165,NULL,NULL,0,29.60,18,1,1,NULL,NULL,NULL,'',1),(422,3,NULL,5,5,'552','','','','','','','',1,'',0,0,0,1579524235,1579524245,NULL,NULL,0,34.50,33,1,1,NULL,NULL,NULL,'',1),(423,6,NULL,3,3,'316','','','','','','','',1,'',0,0,0,1579524268,1579606182,NULL,NULL,0,31.20,18,1,1,NULL,NULL,NULL,'',1),(424,3,NULL,5,5,'552а','','','','','','','',1,'',0,0,0,1579524274,1579524301,NULL,NULL,0,12.00,33,1,1,NULL,NULL,NULL,'',1),(425,3,NULL,5,5,'553','','','','','','','',1,'',0,0,0,1579524335,1579524343,NULL,NULL,0,68.60,33,1,1,NULL,NULL,NULL,'',1),(426,3,NULL,5,5,'554','','','','','','','',1,'',0,0,0,1579524396,1579524418,NULL,NULL,0,34.20,33,1,1,NULL,NULL,NULL,'',1),(427,6,NULL,3,3,'316а','','','','','','','',1,'',0,0,0,1579524456,1579606282,NULL,NULL,0,24.80,18,1,1,NULL,NULL,NULL,'',1),(428,3,NULL,9,9,'972','Пушкинская гостиная','','','','','','',1,'',0,0,0,1579524529,1579524616,NULL,NULL,0,33.70,12,1,1,NULL,NULL,NULL,'',1),(429,6,NULL,3,3,'317','','','','','','','',1,'',0,0,0,1579524679,1579606300,NULL,NULL,0,40.50,18,1,1,NULL,NULL,NULL,'',1),(430,6,NULL,3,3,'319','','','','','','','',1,'',0,0,0,1579524854,1579606320,NULL,NULL,0,50.00,18,1,1,NULL,NULL,NULL,'',1),(431,6,NULL,3,3,'320','','','','','','','',1,'',0,0,0,1579524980,1579606332,NULL,NULL,0,30.00,18,1,1,NULL,NULL,NULL,'',1),(432,3,NULL,6,6,'605','','','','','','','',1,'',0,0,0,1579524982,1579525067,NULL,NULL,1,16.80,33,1,1,NULL,NULL,NULL,'',1),(433,6,NULL,3,3,'320а','','','','','','','',1,'',0,0,0,1579525064,1579606354,NULL,NULL,0,30.00,18,1,1,NULL,NULL,NULL,'',1),(434,3,NULL,6,6,'606','','','','','','','',1,'',0,0,0,1579525110,1579525147,NULL,NULL,0,16.50,33,1,1,NULL,NULL,NULL,'',1),(435,6,NULL,3,3,'322','','','','','','','',1,'',0,0,0,1579525183,1579606373,NULL,NULL,0,34.00,18,1,1,NULL,NULL,NULL,'',1),(436,3,NULL,6,6,'607','','','','','','','',1,'',0,0,0,1579525194,1579525206,NULL,NULL,0,16.90,33,1,1,NULL,NULL,NULL,'',1),(437,3,NULL,6,6,'673','','','','','','','',1,'',0,0,0,1579525256,1579525267,NULL,NULL,0,33.80,33,1,1,NULL,NULL,NULL,'',1),(438,3,NULL,6,6,'675','','','','','','','',1,'',0,0,0,1579525309,1579525320,NULL,NULL,0,34.10,33,1,1,NULL,NULL,NULL,'',1),(439,6,NULL,3,3,'326','','','','','','','',1,'',0,0,0,1579525319,1579606387,NULL,NULL,0,42.00,18,1,1,NULL,NULL,NULL,'',1),(440,3,NULL,7,7,'727а','','','','','','','',1,'',0,0,0,1579525350,1579525361,NULL,NULL,0,16.60,666,1,1,NULL,NULL,NULL,'',1),(441,6,NULL,3,3,'327','','','','','','','',1,'',0,0,0,1579525386,1579606422,NULL,NULL,0,67.00,18,1,1,NULL,NULL,NULL,'',1),(442,3,NULL,7,7,'737','','','','','','','',1,'',0,0,0,1579525390,1579525399,NULL,NULL,0,16.80,33,1,1,NULL,NULL,NULL,'',1),(443,3,NULL,7,7,'738','','','','','','','',1,'',0,0,0,1579525442,1579525453,NULL,NULL,0,74.40,33,1,1,NULL,NULL,NULL,'',1),(444,6,NULL,3,3,'328','','','','','','','',1,'',0,0,0,1579525461,1579606443,NULL,NULL,0,56.00,18,1,1,NULL,NULL,NULL,'',1),(445,3,NULL,7,7,'739','','','','','','','',1,'',0,0,0,1579525479,1579525488,NULL,NULL,0,36.00,33,1,1,NULL,NULL,NULL,'',1),(446,3,NULL,7,7,'740','','','','','','','',1,'',0,0,0,1579525516,1579525528,NULL,NULL,0,16.80,33,1,1,NULL,NULL,NULL,'',1),(447,3,NULL,7,7,'741','','','','','','','',1,'',0,0,0,1579525560,1579525568,NULL,NULL,0,36.00,33,1,1,NULL,NULL,NULL,'',1),(448,6,NULL,3,3,'329','','','','','','','',1,'',0,0,0,1579526458,1579607525,NULL,NULL,0,57.00,18,1,1,NULL,NULL,NULL,'',1),(449,6,NULL,3,3,'330','','','','','','','',1,'',0,0,0,1579526565,1579607634,NULL,NULL,0,57.00,18,1,1,NULL,NULL,NULL,'',1),(450,3,NULL,11,11,'1118','','','','','','','',1,'',0,0,0,1579526575,1579680046,NULL,NULL,0,17.00,36,1,1,NULL,NULL,NULL,'',1),(451,6,NULL,3,3,'332','','','','','','','',1,'',0,0,0,1579526652,1579607542,NULL,NULL,0,49.00,18,1,1,NULL,NULL,NULL,'',1),(452,3,NULL,11,11,'1119','','','','','','','',1,'',0,0,0,1579526652,1579680065,NULL,NULL,0,16.30,36,1,1,NULL,NULL,NULL,'',1),(453,3,NULL,11,11,'1120','','','','','','','',1,'',0,0,0,1579526707,1579526721,NULL,NULL,0,33.70,36,1,1,NULL,NULL,NULL,'',1),(454,6,NULL,3,3,'333','','','','','','','',1,'',0,0,0,1579526712,1579607559,NULL,NULL,0,29.00,18,1,1,NULL,NULL,NULL,'',1),(455,3,NULL,11,11,'1121','','','','','','','',1,'',0,0,0,1579526746,1579526759,NULL,NULL,0,33.60,36,1,1,NULL,NULL,NULL,'',1),(456,3,NULL,11,11,'1122','','','','','','','',1,'',0,0,0,1579526789,1579526803,NULL,NULL,0,33.60,36,1,1,NULL,NULL,NULL,'',1),(457,6,NULL,3,3,'334','','','','','','','',1,'',0,0,0,1579526800,1579607615,NULL,NULL,0,32.00,18,1,1,NULL,NULL,NULL,'',1),(458,3,NULL,11,11,'1123','','','','','','','',1,'',0,0,0,1579526869,1579680082,NULL,NULL,0,16.40,36,1,1,NULL,NULL,NULL,'',1),(459,3,NULL,11,11,'1124','','','','','','','',1,'',0,0,0,1579526906,1579680103,NULL,NULL,0,16.20,36,1,1,NULL,NULL,NULL,'',1),(460,6,NULL,3,3,'336','','','','','','','',1,'',0,0,0,1579526938,1579607687,NULL,NULL,0,39.50,18,1,1,NULL,NULL,NULL,'',1),(461,3,NULL,11,11,'1125','','','','','','','',1,'',0,0,0,1579526950,1579680141,NULL,NULL,0,16.60,36,1,1,NULL,NULL,NULL,'',1),(462,3,NULL,11,11,'1127','','','','','','','',1,'',0,0,0,1579526979,1579680162,NULL,NULL,0,17.50,36,1,1,NULL,NULL,NULL,'',1),(463,3,NULL,11,11,'1128','','','','','','','',1,'',0,0,0,1579527006,1579680178,NULL,NULL,0,16.10,36,1,1,NULL,NULL,NULL,'',1),(464,3,NULL,11,11,'1129','','','','','','','',1,'',0,0,0,1579527035,1579527044,NULL,NULL,0,16.30,36,1,1,NULL,NULL,NULL,'',1),(465,6,NULL,3,3,'337','музей','','','','','','',1,'',0,0,0,1579527060,1579607983,NULL,NULL,1,95.00,18,1,1,NULL,NULL,NULL,'',1),(466,3,NULL,11,11,'1130','Базовый центр интерактивного образования_1','','','','','','',1,'',0,0,0,1579527104,1580200709,NULL,NULL,2,33.00,36,1,1,NULL,NULL,NULL,'',1),(467,3,NULL,11,11,'1131','Базовый центр интерактивного образования_2','','','','','','',1,'',0,0,0,1579527129,1580200726,NULL,NULL,3,33.30,36,1,1,NULL,NULL,NULL,'',1),(468,6,NULL,3,3,'346','','','','','','','',1,'',0,0,0,1579527160,1579608052,NULL,NULL,0,15.60,18,1,1,NULL,NULL,NULL,'',1),(469,3,NULL,11,11,'1132','','','','','','','',1,'',0,0,0,1579527164,1579527176,NULL,NULL,0,33.30,36,1,1,NULL,NULL,NULL,'',1),(470,3,NULL,11,11,'1133','','','','','','','',1,'',0,0,0,1579527203,1579680245,NULL,NULL,0,16.10,36,1,1,NULL,NULL,NULL,'',1),(471,3,NULL,11,11,'1153','','','','','','','',1,'',0,0,0,1579527291,1579527299,NULL,NULL,0,33.10,36,1,1,NULL,NULL,NULL,'',1),(472,6,NULL,4,4,'401','','','','','','','',1,'',0,0,0,1579527306,1579608069,NULL,NULL,0,63.00,18,1,1,NULL,NULL,NULL,'',1),(473,3,NULL,11,11,'1154','','','','','','','',1,'',0,0,0,1579527351,1579864824,NULL,NULL,0,17.40,36,1,1,NULL,NULL,NULL,'',1),(474,6,NULL,4,4,'406','','','','','','','',1,'',0,0,0,1579527373,1579608092,NULL,NULL,0,37.00,18,1,1,NULL,NULL,NULL,'',1),(475,3,NULL,11,11,'1156-1','Класс синхронного перевода_1','','','','','','',1,'',0,0,0,1579527387,1580200782,NULL,NULL,1,33.10,36,1,1,NULL,NULL,NULL,'',1),(476,3,NULL,11,11,'1156-2','Класс синхронного перевода_2','','','','','','',1,'',0,0,0,1579527416,1580200805,NULL,NULL,1,51.70,36,1,1,NULL,NULL,NULL,'',1),(477,3,NULL,1,1,'П-1','','','','','','','',1,'',0,0,0,1579527454,1579527468,NULL,NULL,0,0.00,36,1,1,NULL,NULL,NULL,'',1),(478,6,NULL,4,4,'407','','','','','','','',1,'',0,0,0,1579527498,1579608144,NULL,NULL,0,45.00,18,1,1,NULL,NULL,NULL,'',1),(479,3,NULL,5,5,'530','','','','','','','',1,'',0,0,0,1579527556,1579527587,NULL,NULL,0,30.00,37,1,1,NULL,NULL,NULL,'',1),(480,6,NULL,4,4,'410','','','','','','','',1,'',0,0,0,1579527581,1579608193,NULL,NULL,0,41.00,18,1,1,NULL,NULL,NULL,'',1),(481,3,NULL,5,5,'543','','','','','','','',1,'',0,0,0,1579527620,1579527630,NULL,NULL,0,40.00,37,1,1,NULL,NULL,NULL,'',1),(482,3,NULL,5,5,'546','','','','','','','',1,'',0,0,0,1579527658,1579527666,NULL,NULL,0,72.00,37,1,1,NULL,NULL,NULL,'',1),(483,4,NULL,4,4,'414','','','','','','','',1,'',0,0,0,1579527662,1579527676,NULL,NULL,0,30.30,18,1,1,NULL,NULL,NULL,'',1),(484,6,NULL,4,4,'415','','','','','','','',1,'',0,0,0,1579527732,1579608279,NULL,NULL,0,28.00,18,1,1,NULL,NULL,NULL,'',1),(485,3,NULL,4,4,'468','','','','','','','',1,'',0,0,0,1579528120,1579528171,NULL,NULL,0,34.00,38,1,1,NULL,NULL,NULL,'',1),(486,6,NULL,4,4,'416','','','','','','','',1,'',0,0,0,1579528180,1579608292,NULL,NULL,0,41.00,18,1,1,NULL,NULL,NULL,'',1),(487,3,NULL,4,4,'469','','','','','','','',1,'',0,0,0,1579528196,1579528207,NULL,NULL,0,34.00,38,1,1,NULL,NULL,NULL,'',1),(488,3,NULL,4,4,'411','','','','','','','',1,'',0,0,0,1579528238,1579528248,NULL,NULL,0,34.00,38,1,1,NULL,NULL,NULL,'',1),(489,6,NULL,4,4,'418','','','','','','','',1,'',0,0,0,1579528244,1579608307,NULL,NULL,0,30.00,18,1,1,NULL,NULL,NULL,'',1),(490,3,NULL,4,4,'412','','','','','','','',1,'',0,0,0,1579528282,1579528291,NULL,NULL,0,34.00,38,1,1,NULL,NULL,NULL,'',1),(491,6,NULL,4,4,'419','','','','','','','',1,'',0,0,0,1579528306,1579608328,NULL,NULL,0,40.00,18,1,1,NULL,NULL,NULL,'',1),(492,3,NULL,4,4,'413','','','','','','','',1,'',0,0,0,1579528321,1579528335,NULL,NULL,0,18.00,38,1,1,NULL,NULL,NULL,'',1),(493,3,NULL,4,4,'414','','','','','','','',1,'',0,0,0,1579528359,1579528368,NULL,NULL,0,18.00,38,1,1,NULL,NULL,NULL,'',1),(494,6,NULL,4,4,'422','кабинет Губера','','','','','','',1,'',0,0,0,1579528371,1579608345,NULL,NULL,1,38.00,18,1,1,NULL,NULL,NULL,'',1),(495,3,NULL,4,4,'407','','','','','','','',1,'',0,0,0,1579528395,1579528408,NULL,NULL,0,18.00,38,1,1,NULL,NULL,NULL,'',1),(496,6,NULL,4,4,'423','корейский центр','','','','','','',1,'',0,0,0,1579528472,1579608396,NULL,NULL,0,32.00,18,1,1,NULL,NULL,NULL,'',1),(497,6,NULL,4,4,'424','','','','','','','',1,'',0,0,0,1579528538,1579608511,NULL,NULL,0,30.00,18,1,1,NULL,NULL,NULL,'',1),(498,6,NULL,4,4,'431а','','','','','','','',1,'',0,0,0,1579528595,1579608530,NULL,NULL,0,13.00,18,1,1,NULL,NULL,NULL,'',1),(499,6,NULL,4,4,'433','','','','','','','',1,'',0,0,0,1579528658,1579528677,NULL,NULL,0,47.00,18,1,1,NULL,NULL,NULL,'',1),(500,3,NULL,11,11,'1136','','','','','','','',1,'',0,0,0,1579528866,1579529226,NULL,NULL,2,16.19,19,1,1,NULL,NULL,NULL,'',1),(501,9,NULL,3,3,'302','','','','','','','',1,'',0,0,0,1579529076,1579529088,NULL,NULL,0,105.60,34,1,1,NULL,NULL,NULL,'',1),(502,3,NULL,11,11,'1138','','','','','','','',1,'',0,0,0,1579529092,1579529192,NULL,NULL,1,15.71,19,1,1,NULL,NULL,NULL,'',1),(503,9,NULL,3,3,'303','','','','','','','',1,'',0,0,0,1579529126,1579529994,NULL,NULL,0,53.40,34,1,1,NULL,NULL,NULL,'',1),(504,3,NULL,11,11,'1140','','','','','','','',1,'',0,0,0,1579529269,1579529286,NULL,NULL,0,15.09,19,1,1,NULL,NULL,NULL,'',1),(505,9,NULL,3,3,'304','','','','','','','',1,'',0,0,0,1579529278,1579529289,NULL,NULL,0,48.40,34,1,1,NULL,NULL,NULL,'',1),(506,9,NULL,3,3,'308','','','','','','','',1,'',0,0,0,1579529320,1579529331,NULL,NULL,0,104.70,34,1,1,NULL,NULL,NULL,'',1),(507,3,NULL,11,11,'1141','','','','','','','',1,'',0,0,0,1579529326,1579529348,NULL,NULL,0,16.19,19,1,1,NULL,NULL,NULL,'',1),(508,9,NULL,3,3,'316','','','','','','','',1,'',0,0,0,1579529394,1579529404,NULL,NULL,0,73.50,34,1,1,NULL,NULL,NULL,'',1),(509,3,NULL,11,11,'1143','','','','','','','',1,'',0,0,0,1579529395,1579529410,NULL,NULL,0,36.13,19,1,1,NULL,NULL,NULL,'',1),(510,9,NULL,3,3,'317','','','','','','','',1,'',0,0,0,1579529438,1579529447,NULL,NULL,0,73.50,34,1,1,NULL,NULL,NULL,'',1),(511,3,NULL,11,11,'1144','','','','','','','',1,'',0,0,0,1579529450,1579529463,NULL,NULL,0,32.95,19,1,1,NULL,NULL,NULL,'',1),(512,3,NULL,3,3,'318','','','','','','','',1,'',0,0,0,1579529485,1579529495,NULL,NULL,0,37.80,34,1,1,NULL,NULL,NULL,'',1),(513,3,NULL,11,11,'1146','','','','','','','',1,'',0,0,0,1579529504,1579529518,NULL,NULL,0,34.34,19,1,1,NULL,NULL,NULL,'',1),(514,9,NULL,4,4,'418','','','','','','','',1,'',0,0,0,1579529600,1579529622,NULL,NULL,0,54.90,34,1,1,NULL,NULL,NULL,'',1),(515,3,NULL,3,3,'314','','','','','','','',1,'',0,0,0,1579529691,1579529762,NULL,NULL,0,75.30,34,1,1,NULL,NULL,NULL,'',1),(516,9,NULL,3,3,'315','','','','','','','',1,'',0,0,0,1579529800,1579529810,NULL,NULL,0,75.30,34,1,1,NULL,NULL,NULL,'',1),(517,9,NULL,4,4,'402','','','','','','','',1,'',0,0,0,1579529895,1579529906,NULL,NULL,0,51.40,34,1,1,NULL,NULL,NULL,'',1),(518,9,NULL,4,4,'403','','','','','','','',1,'',0,0,0,1579529936,1579529946,NULL,NULL,0,52.10,34,1,1,NULL,NULL,NULL,'',1),(519,9,NULL,4,4,'404','','','','','','','',1,'',0,0,0,1579530019,1579530030,NULL,NULL,0,51.60,34,1,1,NULL,NULL,NULL,'',1),(520,3,NULL,4,4,'405','','','','','','','',1,'',0,0,0,1579530061,1579530073,NULL,NULL,0,51.40,34,1,1,NULL,NULL,NULL,'',1),(521,9,NULL,4,4,'417','','','','','','','',1,'',0,0,0,1579530107,1579530121,NULL,NULL,0,73.20,34,1,1,NULL,NULL,NULL,'',1),(522,9,NULL,1,1,'113','','','','','','','',1,'',0,0,0,1579530194,1579681905,NULL,NULL,0,146.10,34,1,1,NULL,NULL,NULL,'',1),(523,12,NULL,1,1,'','имени Хохлова','','','','','','',1,'',0,0,0,1579530455,1579530470,NULL,NULL,0,443.95,3,1,1,NULL,NULL,NULL,'',1),(524,12,NULL,1,1,'','СФА','','','','','','',1,'',0,0,0,1579530493,1579530503,NULL,NULL,0,277.48,3,1,1,NULL,NULL,NULL,'',1),(525,12,NULL,1,1,'','ЮФА','','','','','','',1,'',0,0,0,1579530553,1579530561,NULL,NULL,0,277.73,3,1,1,NULL,NULL,NULL,'',1),(526,12,NULL,1,1,'','Ц-22','','','','','','',1,'',0,0,0,1579530589,1579530598,NULL,NULL,0,34.00,3,1,1,NULL,NULL,NULL,'',1),(527,12,NULL,1,1,'','Ц-24б','','','','','','',1,'',0,0,0,1579530623,1579530631,NULL,NULL,0,34.00,3,1,1,NULL,NULL,NULL,'',1),(528,12,NULL,1,1,'','Ц-25','','','','','','',1,'',0,0,0,1579530653,1579606206,NULL,NULL,1,48.19,3,1,1,NULL,NULL,NULL,'',1),(529,12,NULL,1,1,'','Ц-34','','','','','','',1,'',0,0,0,1579530722,1579530792,NULL,NULL,1,34.00,3,1,1,NULL,NULL,NULL,'',1),(530,12,NULL,1,1,'','Ц-35','','','','','','',1,'',0,0,0,1579530754,1579530762,NULL,NULL,0,34.00,3,1,1,NULL,NULL,NULL,'',1),(531,12,NULL,1,1,'','Ц-41','','','','','','',1,'',0,0,0,1579530816,1579530823,NULL,NULL,0,33.51,3,1,1,NULL,NULL,NULL,'',1),(532,12,NULL,1,1,'','Ц-65','','','','','','',1,'',0,0,0,1579530844,1579530852,NULL,NULL,0,34.00,3,1,1,NULL,NULL,NULL,'',1),(533,12,NULL,1,1,'','Ц-67','','','','','','',1,'',0,0,0,1579530872,1579530880,NULL,NULL,0,48.00,3,1,1,NULL,NULL,NULL,'',1),(534,12,NULL,1,1,'1-22а','','','','','','','',1,'',0,0,0,1579530922,1579530931,NULL,NULL,0,32.60,3,1,1,NULL,NULL,NULL,'',1),(535,12,NULL,1,1,'1-31','','','','','','','',1,'',0,0,0,1579530949,1579530958,NULL,NULL,0,48.19,3,1,1,NULL,NULL,NULL,'',1),(536,12,NULL,1,1,'1-32','','','','','','','',1,'',0,0,0,1579530988,1579531001,NULL,NULL,0,48.19,3,1,1,NULL,NULL,NULL,'',1),(537,12,NULL,1,1,'1-80','','','','','','','',1,'',0,0,0,1579531031,1579531042,NULL,NULL,0,34.00,3,1,1,NULL,NULL,NULL,'',1),(538,12,NULL,3,3,'3-32б','','','','','','','',1,'',0,0,0,1579531075,1579531085,NULL,NULL,0,34.00,3,1,1,NULL,NULL,NULL,'',1),(539,12,NULL,3,3,'3-65','','','','','','','',1,'',0,0,0,1579531105,1579531112,NULL,NULL,0,34.00,3,1,1,NULL,NULL,NULL,'',1),(540,12,NULL,4,4,'4-22а','','','','','','','',1,'',0,0,0,1579531134,1579531143,NULL,NULL,0,33.67,3,1,1,NULL,NULL,NULL,'',1),(541,12,NULL,4,4,'4-28','','','','','','','',1,'',0,0,0,1579531165,1579531175,NULL,NULL,0,34.00,3,1,1,NULL,NULL,NULL,'',1),(542,12,NULL,4,4,'4-30','','','','','','','',1,'',0,0,0,1579531197,1579531204,NULL,NULL,0,34.00,3,1,1,NULL,NULL,NULL,'',1),(543,12,NULL,4,4,'4-58','','','','','','','',1,'',0,0,0,1579531230,1579531238,NULL,NULL,0,48.19,3,1,1,NULL,NULL,NULL,'',1),(544,12,NULL,5,5,'5-18','','','','','','','',1,'',0,0,0,1579531267,1579531275,NULL,NULL,0,71.52,3,1,1,NULL,NULL,NULL,'',1),(545,12,NULL,5,5,'5-19','','','','','','','',1,'',0,0,0,1579531302,1579531311,NULL,NULL,0,158.10,3,1,1,NULL,NULL,NULL,'',1),(546,12,NULL,5,5,'5-23','','','','','','','',1,'',0,0,0,1579531329,1579531336,NULL,NULL,0,34.18,3,1,1,NULL,NULL,NULL,'',1),(547,12,NULL,5,5,'5-24','','','','','','','',1,'',0,0,0,1579531375,1579531383,NULL,NULL,0,48.37,3,1,1,NULL,NULL,NULL,'',1),(548,12,NULL,5,5,'5-25','','','','','','','',1,'',0,0,0,1579531401,1579531411,NULL,NULL,0,47.00,3,1,1,NULL,NULL,NULL,'',1),(549,12,NULL,5,5,'5-26','','','','','','','',1,'',0,0,0,1579531429,1579531437,NULL,NULL,0,47.00,3,1,1,NULL,NULL,NULL,'',1),(550,12,NULL,5,5,'5-27','','','','','','','',1,'',0,0,0,1579531457,1579531463,NULL,NULL,0,61.61,3,1,1,NULL,NULL,NULL,'',1),(551,12,NULL,5,5,'5-35','','','','','','','',1,'',0,0,0,1579531483,1579531490,NULL,NULL,0,47.47,3,1,1,NULL,NULL,NULL,'',1),(552,12,NULL,5,5,'5-36','','','','','','','',1,'',0,0,0,1579531509,1579531516,NULL,NULL,0,47.73,3,1,1,NULL,NULL,NULL,'',1),(553,12,NULL,5,5,'5-37','','','','','','','',1,'',0,0,0,1579531539,1579531546,NULL,NULL,0,33.60,3,1,1,NULL,NULL,NULL,'',1),(554,12,NULL,5,5,'5-38','','','','','','','',1,'',0,0,0,1579531566,1579531582,NULL,NULL,0,33.55,3,1,1,NULL,NULL,NULL,'',1),(555,12,NULL,5,5,'5-39','','','','','','','',1,'',0,0,0,1579531599,1579531605,NULL,NULL,0,48.07,3,1,1,NULL,NULL,NULL,'',1),(556,12,NULL,5,5,'5-40','','','','','','','',1,'',0,0,0,1579531621,1579531629,NULL,NULL,0,47.49,3,1,1,NULL,NULL,NULL,'',1),(557,12,NULL,5,5,'5-41','','','','','','','',1,'',0,0,0,1579531650,1579531658,NULL,NULL,0,20.88,3,1,1,NULL,NULL,NULL,'',1),(558,12,NULL,5,5,'5-42','','','','','','','',1,'',0,0,0,1579531676,1579531683,NULL,NULL,0,47.00,3,1,1,NULL,NULL,NULL,'',1),(559,12,NULL,5,5,'5-44','','','','','','','',1,'',0,0,0,1579531700,1579531711,NULL,NULL,0,48.31,3,1,1,NULL,NULL,NULL,'',1),(560,12,NULL,5,5,'5-45','','','','','','','',1,'',0,0,0,1579531731,1579531740,NULL,NULL,0,20.52,3,1,1,NULL,NULL,NULL,'',1),(561,12,NULL,5,5,'5-46','','','','','','','',1,'',0,0,0,1579531766,1579531773,NULL,NULL,0,47.17,3,1,1,NULL,NULL,NULL,'',1),(562,12,NULL,5,5,'5-47','','','','','','','',1,'',0,0,0,1579531792,1579531799,NULL,NULL,0,48.00,3,1,1,NULL,NULL,NULL,'',1),(563,12,NULL,5,5,'5-48','','','','','','','',1,'',0,0,0,1579531816,1579531826,NULL,NULL,0,34.65,3,1,1,NULL,NULL,NULL,'',1),(564,12,NULL,5,5,'5-49','','','','','','','',1,'',0,0,0,1579531869,1579531876,NULL,NULL,0,43.31,3,1,1,NULL,NULL,NULL,'',1),(565,12,NULL,5,5,'5-50','','','','','','','',1,'',0,0,0,1579531895,1579531901,NULL,NULL,0,45.75,3,1,1,NULL,NULL,NULL,'',1),(566,12,NULL,5,5,'5-51','','','','','','','',1,'',0,0,0,1579531923,1579531931,NULL,NULL,0,44.73,3,1,1,NULL,NULL,NULL,'',1),(567,12,NULL,5,5,'5-52','','','','','','','',1,'',0,0,0,1579531948,1579531956,NULL,NULL,0,42.37,3,1,1,NULL,NULL,NULL,'',1),(568,12,NULL,5,5,'5-53','','','','','','','',1,'',0,0,0,1579531971,1579532012,NULL,NULL,1,45.14,3,1,1,NULL,NULL,NULL,'',1),(569,12,NULL,5,5,'5-55','','','','','','','',1,'',0,0,0,1579532035,1579532041,NULL,NULL,0,34.00,3,1,1,NULL,NULL,NULL,'',1),(570,12,NULL,5,5,'5-65','','','','','','','',1,'',0,0,0,1579532059,1579532066,NULL,NULL,0,34.00,3,1,1,NULL,NULL,NULL,'',1),(571,12,NULL,5,5,'5-68','','','','','','','',1,'',0,0,0,1579532091,1579532100,NULL,NULL,0,53.04,3,1,1,NULL,NULL,NULL,'',1),(572,12,NULL,1,1,'1-42','','','','','','','',1,'',0,0,0,1579595459,1579606770,NULL,NULL,2,34.00,3,1,1,NULL,NULL,NULL,'',1),(573,13,NULL,1,1,'116','','','','','','','',1,'',0,0,0,1579595592,1579595620,NULL,NULL,0,40.00,21,1,1,NULL,NULL,NULL,'',1),(574,7,NULL,5,5,'559','','','','','','','',1,'',0,0,0,1579595902,1579595915,NULL,NULL,0,51.80,9,1,1,NULL,NULL,NULL,'',1),(575,13,NULL,1,1,'117','','','','','','','',1,'',0,0,0,1579595951,1579596014,NULL,NULL,0,80.00,21,1,1,NULL,NULL,NULL,'',1),(576,7,NULL,5,5,'560','','','','','','','',1,'',0,0,0,1579595955,1579595966,NULL,NULL,0,34.20,9,1,1,NULL,NULL,NULL,'',1),(577,7,NULL,5,5,'561','','','','','','','',1,'',0,0,0,1579595992,1579596000,NULL,NULL,0,52.10,9,1,1,NULL,NULL,NULL,'',1),(578,13,NULL,2,2,'207','','','','','','','',1,'',0,0,0,1579596061,1579598099,NULL,NULL,0,63.50,21,1,1,NULL,NULL,NULL,'',1),(579,13,NULL,2,2,'208','','','','','','','',1,'',0,0,0,1579598279,1579598294,NULL,NULL,0,63.20,21,1,1,NULL,NULL,NULL,'',1),(580,13,NULL,3,3,'305','','','','','','','',1,'',0,0,0,1579598406,1579598442,NULL,NULL,0,40.00,21,1,1,NULL,NULL,NULL,'',1),(581,13,NULL,4,4,'403','','','','','','','',1,'',0,0,0,1579598601,1579598625,NULL,NULL,0,58.20,21,1,1,NULL,NULL,NULL,'',1),(582,13,NULL,4,4,'406','','','','','','','',1,'',0,0,0,1579598805,1579598870,NULL,NULL,0,58.20,21,1,1,NULL,NULL,NULL,'',1),(583,15,NULL,1,2,'','ББА','','','','','','',1,'',0,0,0,1579598882,1579601118,NULL,NULL,1,420.40,5,1,1,NULL,NULL,NULL,'',1),(584,13,NULL,4,4,'409','','','','','','','',1,'',0,0,0,1579598937,1579598953,NULL,NULL,0,45.70,21,1,1,NULL,NULL,NULL,'',1),(585,15,NULL,1,2,'','М-1','','','','','','',1,'',0,0,0,1579598940,1579601144,NULL,NULL,1,226.60,5,1,1,NULL,NULL,NULL,'',1),(586,15,NULL,1,1,'1А','','','','','','','',1,'',0,0,0,1579599221,1579599231,NULL,NULL,0,21.00,5,1,1,NULL,NULL,NULL,'',1),(587,15,NULL,5,5,'5А','','','','','','','',1,'',0,0,0,1579599283,1579599308,NULL,NULL,0,40.50,5,1,1,NULL,NULL,NULL,'',1),(588,13,NULL,4,4,'410','','','','','','','',1,'',0,0,0,1579599297,1579604846,NULL,NULL,0,18.50,21,1,1,NULL,NULL,NULL,'',1),(589,13,NULL,4,4,'418','','','','','','','',1,'',0,0,0,1579599375,1579599399,NULL,NULL,0,23.10,21,1,1,NULL,NULL,NULL,'',1),(590,15,NULL,5,5,'557','','','','','','','',1,'',0,0,0,1579599375,1579599385,NULL,NULL,0,79.20,5,1,1,NULL,NULL,NULL,'',1),(591,15,NULL,2,2,'221','','','','','','','',1,'',0,0,1,1579599447,1579599447,NULL,NULL,1,51.10,5,1,1,NULL,NULL,NULL,'',1),(592,15,NULL,2,2,'226','','','','','','','',1,'',0,0,0,1579599632,1579599649,NULL,NULL,0,51.60,5,1,1,NULL,NULL,NULL,'',1),(593,13,NULL,4,4,'431','','','','','','','',1,'',0,0,0,1579599679,1579604900,NULL,NULL,0,35.50,21,1,1,NULL,NULL,NULL,'',1),(594,15,NULL,1,1,'124','','','','','','','',1,'',0,0,0,1579599682,1579599692,NULL,NULL,0,40.40,5,1,1,NULL,NULL,NULL,'',1),(595,15,NULL,1,1,'126','','','','','','','',1,'',0,0,0,1579599728,1579599741,NULL,NULL,0,61.20,5,1,1,NULL,NULL,NULL,'',1),(596,15,NULL,2,2,'263','','','','','','','',1,'',0,0,0,1579599777,1579599792,NULL,NULL,0,60.50,5,1,1,NULL,NULL,NULL,'',1),(597,15,NULL,3,3,'3А','','','','','','','',1,'',0,0,0,1579599823,1579599834,NULL,NULL,0,41.60,5,1,1,NULL,NULL,NULL,'',1),(598,15,NULL,3,3,'343','','','','','','','',1,'',0,0,0,1579599878,1579599888,NULL,NULL,0,50.60,5,1,1,NULL,NULL,NULL,'',1),(599,15,NULL,3,3,'359','','','','','','','',1,'',0,0,0,1579599917,1579599926,NULL,NULL,0,52.30,5,1,1,NULL,NULL,NULL,'',1),(600,15,NULL,3,3,'389','','','','','','','',1,'',0,0,0,1579599955,1579599967,NULL,NULL,0,61.80,5,1,1,NULL,NULL,NULL,'',1),(601,15,NULL,3,3,'398','','','','','','','',1,'',0,0,0,1579600018,1579600027,NULL,NULL,0,39.90,5,1,1,NULL,NULL,NULL,'',1),(602,15,NULL,4,4,'426','','','','','','','',1,'',0,0,0,1579600065,1579600074,NULL,NULL,0,39.60,5,1,1,NULL,NULL,NULL,'',1),(603,13,NULL,4,4,'437','','','','','','','',1,'',0,0,0,1579600089,1579604955,NULL,NULL,0,22.40,21,1,1,NULL,NULL,NULL,'',1),(604,15,NULL,4,4,'433','','','','','','','',1,'',0,0,0,1579600110,1579600128,NULL,NULL,0,41.90,5,1,1,NULL,NULL,NULL,'',1),(605,15,NULL,4,4,'461','','','','','','','',1,'',0,0,0,1579600157,1579600168,NULL,NULL,0,52.20,5,1,1,NULL,NULL,NULL,'',1),(606,13,NULL,4,4,'438','','','','','','','',1,'',0,0,0,1579600170,1579604985,NULL,NULL,0,40.10,21,1,1,NULL,NULL,NULL,'',1),(607,13,NULL,4,4,'442','','','','','','','',1,'',0,0,0,1579600277,1579605034,NULL,NULL,0,40.10,21,1,1,NULL,NULL,NULL,'',1),(608,15,NULL,4,4,'462','','','','','','','',1,'',0,0,0,1579600641,1579600652,NULL,NULL,0,40.40,5,1,1,NULL,NULL,NULL,'',1),(609,15,NULL,4,4,'468','','','','','','','',1,'',0,0,0,1579600680,1579600715,NULL,NULL,0,45.70,5,1,1,NULL,NULL,NULL,'',1),(610,15,NULL,1,2,'М-2','','','','','','','',1,'',0,0,0,1579600763,1579600774,NULL,NULL,0,230.00,6,1,1,NULL,NULL,NULL,'',1),(611,15,NULL,4,4,'498Д','','','','','','','',1,'',0,0,0,1579600797,1579600812,NULL,NULL,0,40.00,5,1,1,NULL,NULL,NULL,'',1),(612,15,NULL,5,5,'502','','','','','','','',1,'',0,0,0,1579600834,1579607544,NULL,NULL,1,60.40,5,1,1,NULL,NULL,NULL,'',1),(613,15,NULL,1,1,'199','','','','','','','',1,'',0,0,0,1579600839,1579600851,NULL,NULL,0,59.20,6,1,1,NULL,NULL,NULL,'',1),(614,16,NULL,5,5,'522','','','','','','','',1,'',0,0,0,1579600862,1579601055,NULL,NULL,0,125.70,19,1,1,NULL,NULL,NULL,'',1),(615,15,NULL,2,2,'288','','','','','','','',1,'',0,0,0,1579600884,1579600899,NULL,NULL,0,40.20,6,1,1,NULL,NULL,NULL,'',1),(616,15,NULL,5,5,'519','','','','','','','',1,'',0,0,0,1579600911,1579600922,NULL,NULL,0,40.90,5,1,1,NULL,NULL,NULL,'',1),(617,15,NULL,1,1,'3-Д','','','','','','','',1,'',0,0,0,1579600938,1579600953,NULL,NULL,0,20.80,6,1,1,NULL,NULL,NULL,'',1),(618,15,NULL,5,5,'547','','','','','','','',1,'',0,0,0,1579600949,1579600961,NULL,NULL,0,14.70,5,1,1,NULL,NULL,NULL,'',1),(619,15,NULL,4,4,'4Дм','','','','','','','',1,'',0,0,0,1579600983,1579600995,NULL,NULL,0,20.80,6,1,1,NULL,NULL,NULL,'',1),(620,15,NULL,5,5,'594','','','','','','','',1,'',0,0,0,1579600994,1579601007,NULL,NULL,0,71.80,5,1,1,NULL,NULL,NULL,'',1),(621,15,NULL,5,5,'5Д','','','','','','','',1,'',0,0,0,1579601023,1579601032,NULL,NULL,0,62.20,6,1,1,NULL,NULL,NULL,'',1),(622,15,NULL,4,4,'498-У','','','','','','','',1,'',0,0,0,1579601071,1579601083,NULL,NULL,0,40.50,6,1,1,NULL,NULL,NULL,'',1),(623,15,NULL,4,4,'499-Т','','','','','','','',1,'',0,0,0,1579601113,1579601122,NULL,NULL,0,220.20,6,1,1,NULL,NULL,NULL,'',1),(624,16,NULL,5,5,'511','','','','','','','',1,'',0,0,0,1579601114,1579601131,NULL,NULL,0,147.50,19,1,1,NULL,NULL,NULL,'',1),(625,15,NULL,5,5,'599-Л','','','','','','','',1,'',0,0,0,1579601157,1579601166,NULL,NULL,0,61.30,6,1,1,NULL,NULL,NULL,'',1),(626,16,NULL,4,4,'416','','','','','','','',1,'',0,0,0,1579601181,1579601197,NULL,NULL,0,67.26,19,1,1,NULL,NULL,NULL,'',1),(627,15,NULL,5,5,'598-М','','','','','','','',1,'',0,0,0,1579601206,1579601217,NULL,NULL,0,61.60,6,1,1,NULL,NULL,NULL,'',1),(628,15,NULL,1,1,'193','','','','','','','',1,'',0,0,0,1579601243,1579601254,NULL,NULL,0,61.50,6,1,1,NULL,NULL,NULL,'',1),(629,16,NULL,4,4,'415','','','','','','','',1,'',0,0,0,1579601270,1579601293,NULL,NULL,0,56.64,19,1,1,NULL,NULL,NULL,'',1),(630,15,NULL,1,1,'198-Д','','','','','','','',1,'',0,0,0,1579601285,1579601295,NULL,NULL,0,30.60,6,1,1,NULL,NULL,NULL,'',1),(631,15,NULL,3,3,'398-М','','','','','','','',1,'',0,0,0,1579601343,1579601351,NULL,NULL,0,62.90,6,1,1,NULL,NULL,NULL,'',1),(632,16,NULL,1,1,'101','','','','','','','',1,'',0,0,0,1579601346,1579601943,NULL,NULL,0,59.30,19,1,1,NULL,NULL,NULL,'',1),(633,15,NULL,3,3,'398-Е','','','','','','','',1,'',0,0,0,1579601382,1579601392,NULL,NULL,0,20.30,6,1,1,NULL,NULL,NULL,'',1),(634,15,NULL,4,4,'498-Н','','','','','','','',1,'',0,0,0,1579601416,1579601426,NULL,NULL,0,19.00,6,1,1,NULL,NULL,NULL,'',1),(635,15,NULL,1,1,'199-М','','','','','','','',1,'',0,0,0,1579601485,1579601495,NULL,NULL,0,41.10,6,1,1,NULL,NULL,NULL,'',1),(636,15,NULL,2,2,'298-А','','','','','','','',1,'',0,0,0,1579601522,1579601532,NULL,NULL,0,38.30,6,1,1,NULL,NULL,NULL,'',1),(637,15,NULL,3,3,'398-К','','','','','','','',1,'',0,0,0,1579601695,1579601704,NULL,NULL,0,18.60,6,1,1,NULL,NULL,NULL,'',1),(638,16,NULL,3,3,'301','','','','','','','',1,'',0,0,0,1579602049,1579602069,NULL,NULL,0,41.50,19,1,1,NULL,NULL,NULL,'',1),(639,17,NULL,1,2,'П1','','','','','','','',1,'',0,0,0,1579602131,1579602222,NULL,NULL,1,310.00,14,1,1,NULL,NULL,NULL,'',1),(640,17,NULL,1,2,'П2','','','','','','','',1,'',0,0,0,1579602187,1579602198,NULL,NULL,0,305.50,14,1,1,NULL,NULL,NULL,'',1),(641,16,NULL,3,3,'304','','','','','','','',1,'',0,0,0,1579602200,1579602215,NULL,NULL,0,40.00,19,1,1,NULL,NULL,NULL,'',1),(642,17,NULL,1,2,'П3','','','','','','','',1,'',0,0,0,1579602248,1579602259,NULL,NULL,0,304.90,14,1,1,NULL,NULL,NULL,'',1),(643,16,NULL,3,3,'320','','','','','','','',1,'',0,0,0,1579602258,1579602275,NULL,NULL,0,39.80,19,1,1,NULL,NULL,NULL,'',1),(644,17,NULL,1,2,'П4','','','','','','','',1,'',0,0,0,1579602283,1579602292,NULL,NULL,0,134.30,14,1,1,NULL,NULL,NULL,'',1),(645,16,NULL,3,3,'322','','','','','','','',1,'',0,0,0,1579602332,1579602347,NULL,NULL,0,36.70,19,1,1,NULL,NULL,NULL,'',1),(646,17,NULL,1,2,'П5','','','','','','','',1,'',0,0,0,1579602426,1579602435,NULL,NULL,0,597.10,14,1,1,NULL,NULL,NULL,'',1),(647,16,NULL,4,4,'410','','','','','','','',1,'',0,0,0,1579602428,1579602443,NULL,NULL,0,38.10,19,1,1,NULL,NULL,NULL,'',1),(648,17,NULL,1,2,'П6','','','','','','','',1,'',0,0,0,1579602465,1579602474,NULL,NULL,0,134.20,14,1,1,NULL,NULL,NULL,'',1),(649,17,NULL,1,2,'П7','','','','','','','',1,'',0,0,0,1579602508,1579602519,NULL,NULL,0,306.00,14,1,1,NULL,NULL,NULL,'',1),(650,17,NULL,1,2,'П8','','','','','','','',1,'',0,0,0,1579602549,1579602561,NULL,NULL,0,132.90,14,1,1,NULL,NULL,NULL,'',1),(651,17,NULL,1,2,'П9','','','','','','','',1,'',0,0,0,1579602586,1579602595,NULL,NULL,0,129.10,14,1,1,NULL,NULL,NULL,'',1),(652,17,NULL,2,2,'205','','','','','','','',1,'',0,0,0,1579602631,1579602640,NULL,NULL,0,77.80,14,1,1,NULL,NULL,NULL,'',1),(653,16,NULL,4,4,'413','','','','','','','',1,'',0,0,0,1579602677,1579603894,NULL,NULL,0,42.20,19,1,1,NULL,NULL,NULL,'',1),(654,17,NULL,2,2,'207','','','','','','','',1,'',0,0,0,1579602682,1579602693,NULL,NULL,0,66.30,14,1,1,NULL,NULL,NULL,'',1),(655,17,NULL,2,2,'211','','','','','','','',1,'',0,0,0,1579602833,1579602842,NULL,NULL,0,39.20,14,1,1,NULL,NULL,NULL,'',1),(656,17,NULL,2,2,'212','','','','','','','',1,'',0,0,0,1579602930,1579602940,NULL,NULL,0,42.90,14,1,1,NULL,NULL,NULL,'',1),(657,17,NULL,2,2,'213','','','','','','','',1,'',0,0,0,1579602960,1579602970,NULL,NULL,0,51.40,14,1,1,NULL,NULL,NULL,'',1),(658,17,NULL,2,2,'215','','','','','','','',1,'',0,0,0,1579602991,1579602999,NULL,NULL,0,51.80,14,1,1,NULL,NULL,NULL,'',1),(659,17,NULL,2,2,'217','','','','','','','',1,'',0,0,0,1579603024,1579603033,NULL,NULL,0,51.50,14,1,1,NULL,NULL,NULL,'',1),(660,17,NULL,2,2,'221','','','','','','','',1,'',0,0,0,1579603058,1579603290,NULL,NULL,0,91.70,14,1,1,NULL,NULL,NULL,'',1),(661,17,NULL,2,2,'222','','','','','','','',1,'',0,0,0,1579603323,1579603332,NULL,NULL,0,44.90,14,1,1,NULL,NULL,NULL,'',1),(662,17,NULL,2,2,'223','','','','','','','',1,'',0,0,0,1579603350,1579603359,NULL,NULL,0,57.20,14,1,1,NULL,NULL,NULL,'',1),(663,17,NULL,0,0,'224','','','','','','','',1,'',0,0,0,1579603380,1579603389,NULL,NULL,0,43.30,14,1,1,NULL,NULL,NULL,'',1),(664,17,NULL,2,2,'226','','','','','','','',1,'',0,0,0,1579603410,1579603419,NULL,NULL,0,20.30,14,1,1,NULL,NULL,NULL,'',1),(665,17,NULL,2,2,'227','','','','','','','',1,'',0,0,0,1579603441,1579603450,NULL,NULL,0,92.70,14,1,1,NULL,NULL,NULL,'',1),(666,17,NULL,2,2,'231','','','','','','','',1,'',0,0,0,1579603470,1579603478,NULL,NULL,0,56.30,14,1,1,NULL,NULL,NULL,'',1),(667,17,NULL,2,2,'235','','','','','','','',1,'',0,0,0,1579603500,1579603510,NULL,NULL,0,57.10,14,1,1,NULL,NULL,NULL,'',1),(668,17,NULL,2,2,'237','','','','','','','',1,'',0,0,0,1579603531,1579603540,NULL,NULL,0,81.00,14,1,1,NULL,NULL,NULL,'',1),(669,17,NULL,2,2,'239','','','','','','','',1,'',0,0,0,1579603561,1579603570,NULL,NULL,0,41.20,14,1,1,NULL,NULL,NULL,'',1),(670,17,NULL,2,2,'256','','','','','','','',1,'',0,0,0,1579603589,1579603599,NULL,NULL,0,43.10,14,1,1,NULL,NULL,NULL,'',1),(671,17,NULL,2,2,'259','','','','','','','',1,'',0,0,0,1579603637,1579603645,NULL,NULL,0,41.30,14,1,1,NULL,NULL,NULL,'',1),(672,17,NULL,2,2,'262','','','','','','','',1,'',0,0,0,1579603670,1579603679,NULL,NULL,0,46.50,14,1,1,NULL,NULL,NULL,'',1),(673,17,NULL,2,2,'263','','','','','','','',1,'',0,0,0,1579603704,1579603711,NULL,NULL,0,54.20,14,1,1,NULL,NULL,NULL,'',1),(674,17,NULL,2,2,'267','','','','','','','',1,'',0,0,0,1579603730,1579603738,NULL,NULL,0,72.60,14,1,1,NULL,NULL,NULL,'',1),(675,16,NULL,4,4,'406','','','','','','','',1,'',0,0,0,1579604016,1579604084,NULL,NULL,0,33.60,19,1,1,NULL,NULL,NULL,'',1),(676,16,NULL,4,4,'405','','','','','','','',1,'',0,0,0,1579604202,1579604221,NULL,NULL,0,46.02,19,1,1,NULL,NULL,NULL,'',1),(677,17,NULL,2,2,'258','','','','','','','',1,'',0,0,0,1579604431,1579605063,NULL,NULL,1,20.40,14,1,1,NULL,NULL,NULL,'',NULL),(678,17,NULL,2,2,'260','','','','','','','',1,'',0,0,0,1579605174,1579605237,NULL,NULL,2,20.40,14,1,1,NULL,NULL,NULL,'',1),(679,15,NULL,2,2,'222','','','','','','','',1,'',0,0,0,1579605280,1579605303,NULL,NULL,0,41.00,5,1,1,NULL,NULL,NULL,'',1),(680,15,NULL,2,2,'223','','','','','','','',1,'',0,0,0,1579605342,1579605354,NULL,NULL,0,50.00,5,1,1,NULL,NULL,NULL,'',1),(681,17,NULL,3,3,'313','','','','','','','',1,'',0,0,0,1579605464,1579605492,NULL,NULL,0,57.60,14,1,1,NULL,NULL,NULL,'',1),(682,17,NULL,3,3,'333','','','','','','','',1,'',0,0,0,1579605612,1579605981,NULL,NULL,3,57.60,14,1,1,NULL,NULL,NULL,'',1),(683,15,NULL,2,2,'225','','','','','','','',1,'',0,0,0,1579605756,1579605772,NULL,NULL,0,49.50,5,1,1,NULL,NULL,NULL,'',1),(684,15,NULL,2,2,'227','','','','','','','',1,'',0,0,0,1579605838,1579605849,NULL,NULL,0,54.60,5,1,1,NULL,NULL,NULL,'',1),(685,15,NULL,2,2,'228','','','','','','','',1,'',0,0,0,1579606084,1579606098,NULL,NULL,0,50.00,5,1,1,NULL,NULL,NULL,'',1),(686,17,NULL,4,4,'405','','','','','','','',1,'',0,0,0,1579606085,1579606104,NULL,NULL,0,78.20,14,1,1,NULL,NULL,NULL,'',1),(687,15,NULL,2,2,'230','','','','','','','',1,'',0,0,0,1579606127,1579606224,NULL,NULL,0,49.80,5,1,1,NULL,NULL,NULL,'',1),(688,15,NULL,2,2,'232','','','','','','','',1,'',0,0,0,1579606252,1579606263,NULL,NULL,0,50.50,5,1,1,NULL,NULL,NULL,'',1),(689,15,NULL,2,2,'252','','','','','','','',1,'',0,0,0,1579606286,1579606300,NULL,NULL,0,39.80,5,1,1,NULL,NULL,NULL,'',1),(690,15,NULL,2,2,'254','','','','','','','',1,'',0,0,0,1579606331,1579606343,NULL,NULL,0,40.30,5,1,1,NULL,NULL,NULL,'',1),(691,15,NULL,2,2,'290','','','','','','','',1,'',0,0,0,1579606367,1579606380,NULL,NULL,0,40.20,5,1,1,NULL,NULL,NULL,'',1),(692,12,NULL,1,1,'1-44','','','','','','','',1,'',0,0,0,1579606400,1579606753,NULL,NULL,1,34.00,3,1,1,NULL,NULL,NULL,'',1),(693,15,NULL,2,2,'292','','','','','','','',1,'',0,0,0,1579606405,1579613575,NULL,NULL,2,30.70,3,1,1,NULL,NULL,NULL,'',1),(694,15,NULL,1,1,'121','','','','','','','',1,'',0,0,0,1579606450,1579606460,NULL,NULL,0,50.40,5,1,1,NULL,NULL,NULL,'',1),(695,12,NULL,1,1,'1-72а','','','','','','','',1,'',0,0,0,1579606463,1579606721,NULL,NULL,1,34.00,3,1,1,NULL,NULL,NULL,'',1),(696,15,NULL,1,1,'123','','','','','','','',1,'',0,0,0,1579606491,1579606503,NULL,NULL,0,50.30,5,1,1,NULL,NULL,NULL,'',1),(697,15,NULL,2,2,'242','','','','','','','',1,'',0,0,0,1579606539,1579606557,NULL,NULL,0,50.40,5,1,1,NULL,NULL,NULL,'',1),(698,15,NULL,2,2,'244','','','','','','','',1,'',0,0,0,1579606587,1579606612,NULL,NULL,0,50.40,5,1,1,NULL,NULL,NULL,'',1),(699,17,NULL,4,4,'407','','','','','','','',1,'',0,0,0,1579606616,1579606672,NULL,NULL,0,66.70,14,1,1,NULL,NULL,NULL,'',1),(700,12,NULL,2,2,'2-21','','','','','','','',1,'',0,0,0,1579606627,1579606662,NULL,NULL,0,20.00,3,1,1,NULL,NULL,NULL,'',1),(701,15,NULL,2,2,'268','','','','','','','',1,'',0,0,0,1579606641,1579606653,NULL,NULL,0,60.90,5,1,1,NULL,NULL,NULL,'',1),(702,15,NULL,3,3,'315','','','','','','','',1,'',0,0,0,1579606688,1579606700,NULL,NULL,0,40.90,5,1,1,NULL,NULL,NULL,'',1),(703,17,NULL,4,4,'409','','','','','','','',1,'',0,0,0,1579606762,1579606781,NULL,NULL,0,38.00,14,1,1,NULL,NULL,NULL,'',1),(704,15,NULL,3,3,'317','','','','','','','',1,'',0,0,0,1579606783,1579606805,NULL,NULL,0,40.70,5,1,1,NULL,NULL,NULL,'',1),(705,12,NULL,2,2,'2-26','','','','','','','',1,'',0,0,0,1579606821,1579606833,NULL,NULL,0,20.00,3,1,1,NULL,NULL,NULL,'',1),(706,15,NULL,3,3,'324','','','','','','','',1,'',0,0,0,1579606837,1579606845,NULL,NULL,0,59.30,5,1,1,NULL,NULL,NULL,'',1),(707,17,NULL,4,4,'413','','','','','','','',1,'',0,0,0,1579606837,1579606857,NULL,NULL,0,92.00,14,1,1,NULL,NULL,NULL,'',1),(708,15,NULL,3,3,'327','','','','','','','',1,'',0,0,0,1579606874,1579606886,NULL,NULL,0,61.60,5,1,1,NULL,NULL,NULL,'',1),(709,12,NULL,2,2,'2-31','','','','','','','',1,'',0,0,0,1579606887,1579606898,NULL,NULL,0,34.00,3,1,1,NULL,NULL,NULL,'',1),(710,17,NULL,4,4,'415','','','','','','','',1,'',0,0,0,1579606910,1579606934,NULL,NULL,0,51.60,14,1,1,NULL,NULL,NULL,'',1),(711,15,NULL,3,3,'338','','','','','','','',1,'',0,0,0,1579606914,1579606924,NULL,NULL,0,50.60,5,1,1,NULL,NULL,NULL,'',1),(712,12,NULL,2,2,'2-60','','','','','','','',1,'',0,0,0,1579606929,1579606945,NULL,NULL,0,48.00,3,1,1,NULL,NULL,NULL,'',1),(713,15,NULL,3,3,'367','','','','','','','',1,'',0,0,0,1579606960,1579606973,NULL,NULL,0,44.70,5,1,1,NULL,NULL,NULL,'',1),(714,12,NULL,2,2,'2-63','','','','','','','',1,'',0,0,0,1579606986,1579606998,NULL,NULL,0,48.00,666,1,1,NULL,NULL,NULL,'',1),(715,15,NULL,4,4,'413','','','','','','','',1,'',0,0,0,1579606996,1579607022,NULL,NULL,1,38.30,5,1,1,NULL,NULL,NULL,'',1),(716,17,NULL,4,4,'417','','','','','','','',1,'',0,0,0,1579606999,1579607021,NULL,NULL,0,51.60,14,1,1,NULL,NULL,NULL,'',1),(717,12,NULL,2,2,'2-69','','','','','','','',1,'',0,0,0,1579607038,1579607048,NULL,NULL,0,48.00,3,1,1,NULL,NULL,NULL,'',1),(718,12,NULL,2,2,'2-71','','','','','','','',1,'',0,0,0,1579607079,1579607088,NULL,NULL,0,48.19,3,1,1,NULL,NULL,NULL,'',1),(719,12,NULL,2,2,'2-44','','','','','','','',1,'',0,0,0,1579607131,1579607142,NULL,NULL,0,20.00,3,1,1,NULL,NULL,NULL,'',1),(720,12,NULL,2,2,'2-83','','','','','','','',1,'',0,0,0,1579607173,1579607185,NULL,NULL,0,48.19,3,1,1,NULL,NULL,NULL,'',1),(721,12,NULL,3,3,'3-22','','','','','','','',1,'',0,0,0,1579607213,1579607225,NULL,NULL,0,20.00,3,1,1,NULL,NULL,NULL,'',1),(722,17,NULL,4,4,'421','','','','','','','',1,'',0,0,0,1579607237,1579607295,NULL,NULL,0,0.00,14,1,1,NULL,NULL,NULL,'',1),(723,12,NULL,3,3,'3-23','','','','','','','',1,'',0,0,0,1579607263,1579607280,NULL,NULL,0,20.00,3,1,1,NULL,NULL,NULL,'',1),(724,12,NULL,3,3,'3-32','','','','','','','',1,'',0,0,0,1579607313,1579607323,NULL,NULL,0,48.19,3,1,1,NULL,NULL,NULL,'',1),(725,12,NULL,3,3,'3-69','','','','','','','',1,'',0,0,0,1579607367,1579607379,NULL,NULL,0,34.00,3,1,1,NULL,NULL,NULL,'',1),(726,17,NULL,4,4,'423','','','','','','','',1,'',0,0,0,1579607384,1579607410,NULL,NULL,0,58.00,14,1,1,NULL,NULL,NULL,'',1),(727,12,NULL,4,4,'4-01','','','','','','','',1,'',0,0,0,1579607449,1579607458,NULL,NULL,0,20.00,3,1,1,NULL,NULL,NULL,'',1),(728,12,NULL,4,4,'4-02','','','','','','','',1,'',0,0,0,1579607487,1579607495,NULL,NULL,0,20.00,3,1,1,NULL,NULL,NULL,'',1),(729,12,NULL,4,4,'4-10','','','','','','','',1,'',0,0,0,1579607522,1579607534,NULL,NULL,0,34.00,3,1,1,NULL,NULL,NULL,'',1),(730,12,NULL,4,4,'4-12','','','','','','','',1,'',0,0,0,1579607558,1579607568,NULL,NULL,0,20.00,3,1,1,NULL,NULL,NULL,'',1),(731,12,NULL,4,4,'4-17','','','','','','','',1,'',0,0,0,1579607613,1579607621,NULL,NULL,0,34.00,3,1,1,NULL,NULL,NULL,'',1),(732,15,NULL,5,5,'503','','','','','','','',1,'',0,0,0,1579607646,1579607664,NULL,NULL,0,40.50,5,1,1,NULL,NULL,NULL,'',1),(733,12,NULL,4,4,'4-23а','','','','','','','',1,'',0,0,0,1579607655,1579607678,NULL,NULL,0,48.19,3,1,1,NULL,NULL,NULL,'',1),(734,15,NULL,5,5,'532','','','','','','','',1,'',0,0,0,1579607696,1579607710,NULL,NULL,0,62.90,5,1,1,NULL,NULL,NULL,'',1),(735,12,NULL,4,4,'4-25','','','','','','','',1,'',0,0,0,1579607706,1579607716,NULL,NULL,0,34.00,3,1,1,NULL,NULL,NULL,'',1),(736,15,NULL,5,5,'538','','','','','','','',1,'',0,0,0,1579607743,1579607755,NULL,NULL,0,18.70,5,1,1,NULL,NULL,NULL,'',1),(737,12,NULL,4,4,'4-26','','','','','','','',1,'',0,0,0,1579607745,1579607756,NULL,NULL,0,48.00,3,1,1,NULL,NULL,NULL,'',1),(738,15,NULL,5,5,'548','','','','','','','',1,'',0,0,0,1579607790,1579607799,NULL,NULL,0,60.80,5,1,1,NULL,NULL,NULL,'',1),(739,12,NULL,4,4,'4-27','','','','','','','',1,'',0,0,0,1579607824,1579607842,NULL,NULL,1,34.00,3,1,1,NULL,NULL,NULL,'',1),(740,12,NULL,4,4,'4-31','','','','','','','',1,'',0,0,0,1579607899,1579607909,NULL,NULL,0,48.19,3,1,1,NULL,NULL,NULL,'',1),(741,3,NULL,10,10,'1043','','','','','','','',1,'',0,0,0,1579608000,1579608018,NULL,NULL,0,51.10,12,1,1,NULL,NULL,NULL,'',1),(742,3,NULL,10,10,'1043а','','','','','','','',1,'',0,0,0,1579608051,1579608071,NULL,NULL,0,50.00,12,1,1,NULL,NULL,NULL,'',1),(743,3,NULL,10,10,'1044','','','','','','','',1,'',0,0,0,1579608112,1579608125,NULL,NULL,0,31.90,12,1,1,NULL,NULL,NULL,'',1),(744,17,NULL,4,4,'429','','','','','','','',1,'',0,0,0,1579608163,1579608242,NULL,NULL,1,93.00,14,1,1,NULL,NULL,NULL,'',1),(745,3,NULL,10,10,'1047','','','','','','','',1,'',0,0,0,1579608248,1579608264,NULL,NULL,0,33.70,12,1,1,NULL,NULL,NULL,'',1),(746,3,NULL,10,10,'1048','','','','','','','',1,'',0,0,0,1579608289,1579608302,NULL,NULL,0,33.30,12,1,1,NULL,NULL,NULL,'',1),(747,17,NULL,4,4,'433','','','','','','','',1,'',0,0,0,1579608329,1579608352,NULL,NULL,0,56.90,14,1,1,NULL,NULL,NULL,'',1),(748,17,NULL,4,4,'437','','','','','','','',1,'',0,0,0,1579608404,1579608427,NULL,NULL,0,56.80,14,1,1,NULL,NULL,NULL,'',1),(749,6,NULL,4,4,'414','','','','','','','',1,'',0,0,0,1579608457,1579608475,NULL,NULL,0,30.30,18,1,1,NULL,NULL,NULL,'',1),(750,17,NULL,4,4,'439','','','','','','','',1,'',0,0,0,1579608475,1579608492,NULL,NULL,0,71.10,14,1,1,NULL,NULL,NULL,'',1),(751,17,NULL,4,4,'441','','','','','','','',1,'',0,0,0,1579608542,1579608560,NULL,NULL,0,41.30,14,1,1,NULL,NULL,NULL,'',1),(752,17,NULL,4,4,'443','','','','','','','',1,'',0,0,0,1579608613,1579608633,NULL,NULL,0,58.00,14,1,1,NULL,NULL,NULL,'',1),(753,17,NULL,4,4,'445','','','','','','','',1,'',0,0,0,1579608685,1579608702,NULL,NULL,0,38.90,14,1,1,NULL,NULL,NULL,'',1),(754,3,NULL,10,10,'1049','','','','','','','',1,'',0,0,0,1579608726,1579608741,NULL,NULL,0,33.70,12,1,1,NULL,NULL,NULL,'',1),(755,17,NULL,4,4,'447','','','','','','','',1,'',0,0,0,1579608748,1579608768,NULL,NULL,0,25.60,14,1,1,NULL,NULL,NULL,'',1),(756,3,NULL,10,10,'1050','','','','','','','',1,'',0,0,0,1579608776,1579608787,NULL,NULL,0,33.50,12,1,1,NULL,NULL,NULL,'',1),(757,3,NULL,10,10,'1052','','','','','','','',1,'',0,0,0,1579608814,1579608823,NULL,NULL,0,34.10,12,1,1,NULL,NULL,NULL,'',1),(758,17,NULL,4,4,'448','','','','','','','',1,'',0,0,0,1579608815,1579608835,NULL,NULL,0,20.20,14,1,1,NULL,NULL,NULL,'',1),(759,16,NULL,3,3,'317','','','','','','','',1,'',0,0,0,1579608865,1579608889,NULL,NULL,0,36.60,19,1,1,NULL,NULL,NULL,'',1),(760,17,NULL,4,4,'450','','','','','','','',1,'',0,0,0,1579608884,1579608931,NULL,NULL,0,43.20,14,1,1,NULL,NULL,NULL,'',1),(761,16,NULL,4,4,'414','','','','','','','',1,'',0,0,0,1579608995,1579609013,NULL,NULL,0,38.50,19,1,1,NULL,NULL,NULL,'',1),(762,16,NULL,3,3,'302','','','','','','','',1,'',0,0,0,1579609087,1579609110,NULL,NULL,0,18.70,19,1,1,NULL,NULL,NULL,'',1),(763,16,NULL,3,3,'303','','','','','','','',1,'',0,0,0,1579609168,1579609199,NULL,NULL,0,18.80,19,1,1,NULL,NULL,NULL,'',1),(764,16,NULL,3,3,'305','','','','','','','',1,'',0,0,0,1579609257,1579609288,NULL,NULL,0,19.60,19,1,1,NULL,NULL,NULL,'',1),(765,12,NULL,4,4,'4-34','','','','','','','',1,'',0,0,0,1579609297,1579609309,NULL,NULL,0,48.19,3,1,1,NULL,NULL,NULL,'',1),(766,16,NULL,3,3,'321','','','','','','','',1,'',0,0,0,1579609344,1579609390,NULL,NULL,0,19.40,19,1,1,NULL,NULL,NULL,'',1),(767,12,NULL,4,4,'4-36','','','','','','','',1,'',0,0,0,1579609345,1579609355,NULL,NULL,0,48.19,3,1,1,NULL,NULL,NULL,'',1),(768,16,NULL,3,3,'318','','','','','','','',1,'',0,0,0,1579609439,1579609455,NULL,NULL,0,19.50,19,1,1,NULL,NULL,NULL,'',1),(769,12,NULL,4,4,'4-38','','','','','','','',1,'',0,0,0,1579609533,1579609542,NULL,NULL,0,34.18,3,1,1,NULL,NULL,NULL,'',1),(770,16,NULL,3,3,'319','','','','','','','',1,'',0,0,0,1579609536,1579609581,NULL,NULL,0,19.00,19,1,1,NULL,NULL,NULL,'',1),(771,12,NULL,4,4,'4-39','','','','','','','',1,'',0,0,0,1579609586,1579609598,NULL,NULL,0,34.18,3,1,1,NULL,NULL,NULL,'',1),(772,3,NULL,8,8,'831','','','','','','','',1,'',0,0,0,1579609621,1579609631,NULL,NULL,0,31.20,12,1,1,NULL,NULL,NULL,'',1),(773,16,NULL,4,4,'404','','','','','','','',1,'',0,0,0,1579609629,1579609656,NULL,NULL,0,20.80,19,1,1,NULL,NULL,NULL,'',1),(774,12,NULL,4,4,'4-39а','','','','','','','',1,'',0,0,0,1579609630,1579609641,NULL,NULL,0,48.19,3,1,1,NULL,NULL,NULL,'',1),(775,3,NULL,8,8,'834','','','','','','','',1,'',0,0,0,1579609662,1579609812,NULL,NULL,0,15.90,12,1,1,NULL,NULL,NULL,'',1),(776,12,NULL,4,4,'4-40','','','','','','','',1,'',0,0,0,1579609664,1579609672,NULL,NULL,0,34.18,3,1,1,NULL,NULL,NULL,'',1),(777,3,NULL,8,8,'836','','','','','','','',1,'',0,0,0,1579609720,1579609733,NULL,NULL,0,36.50,12,1,1,NULL,NULL,NULL,'',1),(778,16,NULL,4,4,'401','','','','','','','',1,'',0,0,0,1579609771,1579609818,NULL,NULL,0,44.84,19,1,1,NULL,NULL,NULL,'',1),(779,17,NULL,4,4,'451','','','','','','','',1,'',0,0,0,1579609820,1579609879,NULL,NULL,1,78.20,14,1,1,NULL,NULL,NULL,'',1),(780,3,NULL,8,8,'837','','','','','','','',1,'',0,0,0,1579609847,1579609857,NULL,NULL,0,16.30,12,1,1,NULL,NULL,NULL,'',1),(781,16,NULL,4,4,'417','','','','','','','',1,'',0,0,0,1579609878,1579609892,NULL,NULL,0,42.40,19,1,1,NULL,NULL,NULL,'',1),(782,3,NULL,8,8,'838','','','','','','','',1,'',0,0,0,1579609889,1579609900,NULL,NULL,0,16.30,12,1,1,NULL,NULL,NULL,'',1),(783,3,NULL,8,8,'839','','','','','','','',1,'',0,0,0,1579609927,1579609936,NULL,NULL,0,33.60,12,1,1,NULL,NULL,NULL,'',1),(784,16,NULL,4,4,'418','','','','','','','',1,'',0,0,0,1579609945,1579609963,NULL,NULL,0,38.10,19,1,1,NULL,NULL,NULL,'',1),(785,12,NULL,4,4,'4-41','','','','','','','',1,'',0,0,0,1579609992,1579610006,NULL,NULL,0,0.00,3,1,1,NULL,NULL,NULL,'',1),(786,3,NULL,8,8,'848','','','','','','','',1,'',0,0,0,1579609993,1579610006,NULL,NULL,0,33.90,12,1,1,NULL,NULL,NULL,'',1),(787,12,NULL,4,4,'4-42','','','','','','','',1,'',0,0,0,1579610038,1579610051,NULL,NULL,0,48.19,3,1,1,NULL,NULL,NULL,'',1),(788,3,NULL,8,8,'849','','','','','','','',1,'',0,0,0,1579610049,1579610059,NULL,NULL,0,16.90,12,1,1,NULL,NULL,NULL,'',1),(789,3,NULL,8,8,'858','','','','','','','',1,'',0,0,0,1579610094,1579610104,NULL,NULL,0,51.10,12,1,1,NULL,NULL,NULL,'',1),(790,12,NULL,4,4,'4-48','','','','','','','',1,'',0,0,0,1579610099,1579610109,NULL,NULL,0,48.19,3,1,1,NULL,NULL,NULL,'',1),(791,3,NULL,9,9,'932','','','','','','','',1,'',0,0,0,1579610129,1579610138,NULL,NULL,0,16.00,12,1,1,NULL,NULL,NULL,'',1),(792,12,NULL,4,4,'4-50','','','','','','','',1,'',0,0,0,1579610137,1579610149,NULL,NULL,0,34.18,3,1,1,NULL,NULL,NULL,'',1),(793,3,NULL,9,9,'933','','','','','','','',1,'',0,0,0,1579610174,1579610183,NULL,NULL,0,16.90,12,1,1,NULL,NULL,NULL,'',1),(794,12,NULL,4,4,'4-51','','','','','','','',1,'',0,0,0,1579610176,1579610186,NULL,NULL,0,0.00,3,1,1,NULL,NULL,NULL,'',1),(795,3,NULL,9,9,'937','','','','','','','',1,'',0,0,0,1579610211,1579610220,NULL,NULL,0,15.90,12,1,1,NULL,NULL,NULL,'',1),(796,12,NULL,4,4,'4-72','','','','','','','',1,'',0,0,0,1579610221,1579610231,NULL,NULL,0,34.18,3,1,1,NULL,NULL,NULL,'',1),(797,3,NULL,9,9,'939','','','','','','','',1,'',0,0,0,1579610247,1579610256,NULL,NULL,0,16.40,12,1,1,NULL,NULL,NULL,'',1),(798,12,NULL,4,4,'4-73','','','','','','','',1,'',0,0,0,1579610258,1579610266,NULL,NULL,0,48.19,3,1,1,NULL,NULL,NULL,'',1),(799,3,NULL,9,9,'949','','','','','','','',1,'',0,0,0,1579610281,1579610292,NULL,NULL,0,36.30,12,1,1,NULL,NULL,NULL,'',1),(800,12,NULL,4,4,'4-74','','','','','','','',1,'',0,0,0,1579610301,1579610320,NULL,NULL,0,34.18,3,1,1,NULL,NULL,NULL,'',1),(801,3,NULL,9,9,'953','','','','','','','',1,'',0,0,0,1579610318,1579610327,NULL,NULL,0,35.00,12,1,1,NULL,NULL,NULL,'',1),(802,12,NULL,4,4,'4-75','','','','','','','',1,'',0,0,0,1579610344,1579610369,NULL,NULL,0,48.19,3,1,1,NULL,NULL,NULL,'',1),(803,3,NULL,9,9,'955','','','','','','','',1,'',0,0,0,1579610362,1579610370,NULL,NULL,0,33.80,12,1,1,NULL,NULL,NULL,'',1),(804,3,NULL,9,9,'958','','','','','','','',1,'',0,0,0,1579610399,1579610411,NULL,NULL,0,33.70,12,1,1,NULL,NULL,NULL,'',1),(805,12,NULL,4,4,'4-77','','','','','','','',1,'',0,0,0,1579610407,1579610416,NULL,NULL,0,34.18,3,1,1,NULL,NULL,NULL,'',1),(806,12,NULL,4,4,'4-78','','','','','','','',1,'',0,0,0,1579610436,1579610458,NULL,NULL,1,34.18,3,1,1,NULL,NULL,NULL,'',1),(807,3,NULL,9,9,'961','','','','','','','',1,'',0,0,0,1579610437,1579610452,NULL,NULL,0,16.40,12,1,1,NULL,NULL,NULL,'',1),(808,3,NULL,9,9,'962','','','','','','','',1,'',0,0,0,1579610486,1579610550,NULL,NULL,0,34.30,12,1,1,NULL,NULL,NULL,'',1),(809,12,NULL,4,4,'4-78а','','','','','','','',1,'',0,0,0,1579610490,1579610501,NULL,NULL,0,34.18,3,1,1,NULL,NULL,NULL,'',1),(810,3,NULL,9,9,'967','','','','','','','',1,'',0,0,0,1579610595,1579610688,NULL,NULL,0,34.20,12,1,1,NULL,NULL,NULL,'',1),(811,3,NULL,9,9,'970','','','','','','','',1,'',0,0,0,1579610722,1579610732,NULL,NULL,0,33.90,12,1,1,NULL,NULL,NULL,'',1),(812,17,NULL,4,4,'455','','','','','','','',1,'',0,0,0,1579610735,1579610757,NULL,NULL,0,104.30,14,1,1,NULL,NULL,NULL,'',1),(813,3,NULL,10,10,'1009а','','','','','','','',1,'',0,0,0,1579610767,1579610846,NULL,NULL,0,16.20,12,1,1,NULL,NULL,NULL,'',1),(814,17,NULL,4,4,'457','','','','','','','',1,'',0,0,0,1579610857,1579610875,NULL,NULL,0,38.90,14,1,1,NULL,NULL,NULL,'',1),(815,17,NULL,4,4,'459','','','','','','','',1,'',0,0,0,1579610922,1579610951,NULL,NULL,0,58.00,14,1,1,NULL,NULL,NULL,'',1),(816,17,NULL,4,4,'461','','','','','','','',1,'',0,0,0,1579611066,1579611135,NULL,NULL,0,41.30,14,1,1,NULL,NULL,NULL,'',1),(817,3,NULL,10,10,'1011','','','','','','','',1,'',0,0,0,1579611129,1579611140,NULL,NULL,0,16.70,12,1,1,NULL,NULL,NULL,'',1),(818,3,NULL,10,10,'1012','','','','','','','',1,'',0,0,0,1579611193,1579611206,NULL,NULL,0,16.50,12,1,1,NULL,NULL,NULL,'',1),(819,17,NULL,4,4,'463','','','','','','','',1,'',0,0,0,1579611228,1579611250,NULL,NULL,0,27.00,14,1,1,NULL,NULL,NULL,'',1),(820,3,NULL,10,10,'1019','','','','','','','',1,'',0,0,0,1579611236,1579611245,NULL,NULL,0,16.60,12,1,1,NULL,NULL,NULL,'',1),(821,3,NULL,10,10,'1020','','','','','','','',1,'',0,0,0,1579611281,1579611289,NULL,NULL,0,17.10,12,1,1,NULL,NULL,NULL,'',1),(822,17,NULL,4,4,'467','','','','','','','',1,'',0,0,0,1579611302,1579611323,NULL,NULL,0,25.50,14,1,1,NULL,NULL,NULL,'',1),(823,3,NULL,10,10,'1022','','','','','','','',1,'',0,0,0,1579611311,1579611317,NULL,NULL,0,17.10,12,1,1,NULL,NULL,NULL,'',1),(824,3,NULL,10,10,'1025','','','','','','','',1,'',0,0,0,1579611351,1579611359,NULL,NULL,0,16.60,12,1,1,NULL,NULL,NULL,'',1),(825,17,NULL,4,4,'469','','','','','','','',1,'',0,0,0,1579611371,1579611390,NULL,NULL,0,47.30,14,1,1,NULL,NULL,NULL,'',1),(826,3,NULL,10,10,'1026','','','','','','','',1,'',0,0,0,1579611388,1579611398,NULL,NULL,0,16.20,12,1,1,NULL,NULL,NULL,'',1),(827,3,NULL,10,10,'1027','','','','','','','',1,'',0,0,0,1579611424,1579611438,NULL,NULL,0,15.90,12,1,1,NULL,NULL,NULL,'',1),(828,17,NULL,5,5,'503','','','','','','','',1,'',0,0,0,1579611462,1579611481,NULL,NULL,0,73.40,14,1,1,NULL,NULL,NULL,'',1),(829,3,NULL,10,10,'1030','','','','','','','',1,'',0,0,0,1579611475,1579611484,NULL,NULL,0,15.90,12,1,1,NULL,NULL,NULL,'',1),(830,3,NULL,10,10,'1031','','','','','','','',1,'',0,0,0,1579611509,1579611519,NULL,NULL,0,16.00,12,1,1,NULL,NULL,NULL,'',1),(831,17,NULL,5,5,'507','','','','','','','',1,'',0,0,0,1579611522,1579611539,NULL,NULL,0,93.40,14,1,1,NULL,NULL,NULL,'',1),(832,12,NULL,5,5,'5-01','','','','','','','',1,'',0,0,0,1579611546,1579611677,NULL,NULL,1,48.19,3,1,1,NULL,NULL,NULL,'',1),(833,3,NULL,10,10,'1032','','','','','','','',1,'',0,0,0,1579611551,1579611570,NULL,NULL,0,17.20,12,1,1,NULL,NULL,NULL,'',1),(834,12,NULL,5,5,'5-02','','','','','','','',1,'',0,0,0,1579611605,1579611694,NULL,NULL,1,48.19,3,1,1,NULL,NULL,NULL,'',1),(835,17,NULL,5,5,'509','','','','','','','',1,'',0,0,0,1579611607,1579611633,NULL,NULL,0,57.90,14,1,1,NULL,NULL,NULL,'',1),(836,12,NULL,5,5,'5-03','','','','','','','',1,'',0,0,0,1579611643,1579611656,NULL,NULL,0,48.19,3,1,1,NULL,NULL,NULL,'',1),(837,17,NULL,5,5,'513','','','','','','','',1,'',0,0,0,1579611683,1579611703,NULL,NULL,0,92.00,14,1,1,NULL,NULL,NULL,'',1),(838,12,NULL,5,5,'5-04','','','','','','','',1,'',0,0,0,1579611744,1579611784,NULL,NULL,0,48.19,3,1,1,NULL,NULL,NULL,'',1),(839,17,NULL,5,5,'515','','','','','','','',1,'',0,0,0,1579611752,1579611783,NULL,NULL,0,53.40,14,1,1,NULL,NULL,NULL,'',1),(840,12,NULL,5,5,'5-05а','','','','','','','',1,'',0,0,0,1579611810,1579611820,NULL,NULL,0,48.19,3,1,1,NULL,NULL,NULL,'',1),(841,17,NULL,5,5,'519','','','','','','','',1,'',0,0,0,1579611849,1579612068,NULL,NULL,1,144.80,14,1,1,NULL,NULL,NULL,'',1),(842,12,NULL,5,5,'5-05б','','','','','','','',1,'',0,0,0,1579611856,1579611871,NULL,NULL,0,48.19,3,1,1,NULL,NULL,NULL,'',1),(843,12,NULL,5,5,'5-06','','','','','','','',1,'',0,0,0,1579611902,1579611912,NULL,NULL,0,48.19,3,1,1,NULL,NULL,NULL,'',1),(844,12,NULL,5,5,'5-15','','','','','','','',1,'',0,0,0,1579611955,1579611965,NULL,NULL,0,61.00,3,1,1,NULL,NULL,NULL,'',1),(845,12,NULL,5,5,'5-16','','','','','','','',1,'',0,0,0,1579612006,1579612017,NULL,NULL,0,48.19,3,1,1,NULL,NULL,NULL,'',1),(846,12,NULL,5,5,'5-17','','','','','','','',1,'',0,0,0,1579612047,1579612056,NULL,NULL,0,34.00,3,1,1,NULL,NULL,NULL,'',1),(847,12,NULL,5,5,'5-33','','','','','','','',1,'',0,0,0,1579612096,1579612116,NULL,NULL,1,34.18,3,1,1,NULL,NULL,NULL,'',1),(848,3,NULL,10,10,'1033','','','','','','','',1,'',0,0,0,1579612107,1579612115,NULL,NULL,0,16.70,12,1,1,NULL,NULL,NULL,'',1),(849,17,NULL,5,5,'521','','','','','','','',1,'',0,0,0,1579612122,1579612145,NULL,NULL,0,57.90,14,1,1,NULL,NULL,NULL,'',1),(850,12,NULL,5,5,'5-34','','','','','','','',1,'',0,0,0,1579612139,1579612303,NULL,NULL,0,34.18,3,1,1,NULL,NULL,NULL,'',1),(851,3,NULL,10,10,'1034','','','','','','','',1,'',0,0,0,1579612141,1579612149,NULL,NULL,0,17.30,12,1,1,NULL,NULL,NULL,'',1),(852,3,NULL,10,10,'1046','','','','','','','',1,'',0,0,0,1579612172,1579612183,NULL,NULL,0,33.70,12,1,1,NULL,NULL,NULL,'',1),(853,12,NULL,5,5,'5-60','','','','','','','',1,'',0,0,0,1579612185,1579612209,NULL,NULL,1,34.18,3,1,1,NULL,NULL,NULL,'',1),(854,3,NULL,10,10,'1051','','','','','','','',1,'',0,0,0,1579612207,1579612225,NULL,NULL,0,16.30,12,1,1,NULL,NULL,NULL,'',1),(855,12,NULL,5,5,'5-61','','','','','','','',1,'',0,0,0,1579612229,1579612242,NULL,NULL,0,48.19,3,1,1,NULL,NULL,NULL,'',1),(856,17,NULL,5,5,'525','','','','','','','',1,'',0,0,0,1579612290,1579612307,NULL,NULL,0,93.40,14,1,1,NULL,NULL,NULL,'',1),(857,17,NULL,5,5,'529','','','','','','','',1,'',0,0,0,1579612387,1579612405,NULL,NULL,0,83.50,14,1,1,NULL,NULL,NULL,'',1),(858,3,NULL,10,10,'1053','','','','','','','',1,'',0,0,0,1579612424,1579612447,NULL,NULL,0,33.70,12,1,1,NULL,NULL,NULL,'',1),(859,3,NULL,10,10,'1054','','','','','','','',1,'',0,0,0,1579612551,1579612568,NULL,NULL,0,33.60,12,1,1,NULL,NULL,NULL,'',1),(860,3,NULL,10,10,'1056','','','','','','','',1,'',0,0,0,1579612604,1579612612,NULL,NULL,0,33.50,12,1,1,NULL,NULL,NULL,'',1),(861,17,NULL,5,5,'535','','','','','','','',1,'',0,0,0,1579612617,1579612636,NULL,NULL,0,93.40,14,1,1,NULL,NULL,NULL,'',1),(862,3,NULL,10,10,'1058','','','','','','','',1,'',0,0,0,1579612645,1579612656,NULL,NULL,0,33.90,12,1,1,NULL,NULL,NULL,'',1),(863,3,NULL,10,10,'1061','','','','','','','',1,'',0,0,0,1579612699,1579612709,NULL,NULL,0,15.90,12,1,1,NULL,NULL,NULL,'',1),(864,17,NULL,5,5,'539','','','','','','','',1,'',0,0,0,1579612711,1579612727,NULL,NULL,0,97.00,14,1,1,NULL,NULL,NULL,'',1),(865,17,NULL,5,5,'541','','','','','','','',1,'',0,0,0,1579612793,1579612811,NULL,NULL,0,57.90,14,1,1,NULL,NULL,NULL,'',1),(866,17,NULL,5,5,'543','','','','','','','',1,'',0,0,0,1579612859,1579612876,NULL,NULL,0,39.00,14,1,1,NULL,NULL,NULL,'',1),(867,10,NULL,1,1,'1.30','','','','','','','',1,'',0,0,0,1579612865,1579612892,NULL,NULL,1,84.00,17,1,1,NULL,NULL,NULL,'',1),(868,17,NULL,5,5,'545','','','','','','','',1,'',0,0,0,1579612933,1579612970,NULL,NULL,1,104.90,14,1,1,NULL,NULL,NULL,'',1),(869,13,NULL,2,2,'209','','','','','','','',1,'',0,0,0,1579612986,1579613002,NULL,NULL,0,39.30,9,1,1,NULL,NULL,NULL,'',1),(870,13,NULL,2,2,'210','','','','','','','',1,'',0,0,0,1579613025,1579613039,NULL,NULL,0,57.10,9,1,1,NULL,NULL,NULL,'',1),(871,17,NULL,5,5,'549','','','','','','','',1,'',0,0,0,1579613063,1579613079,NULL,NULL,0,104.90,14,1,1,NULL,NULL,NULL,'',1),(872,13,NULL,2,2,'215','','','','','','','',1,'',0,0,0,1579613066,1579613077,NULL,NULL,0,61.80,9,1,1,NULL,NULL,NULL,'',1),(873,13,NULL,2,2,'229','','','','','','','',1,'',0,0,0,1579613103,1579613113,NULL,NULL,0,57.80,9,1,1,NULL,NULL,NULL,'',1),(874,17,NULL,5,5,'553','','','','','','','',1,'',0,0,0,1579613123,1579613141,NULL,NULL,0,57.90,14,1,1,NULL,NULL,NULL,'',1),(875,13,NULL,2,2,'235','','','','','','','',1,'',0,0,0,1579613138,1579613150,NULL,NULL,0,63.10,9,1,1,NULL,NULL,NULL,'',1),(876,13,NULL,2,2,'219','','','','','','','',1,'',0,0,0,1579613180,1579613194,NULL,NULL,0,40.00,9,1,1,NULL,NULL,NULL,'',1),(877,17,NULL,5,5,'555','','','','','','','',1,'',0,0,0,1579613188,1579613213,NULL,NULL,0,34.50,14,1,1,NULL,NULL,NULL,'',1),(878,17,NULL,5,5,'556','','','','','','','',1,'',0,0,0,1579613287,1579613306,NULL,NULL,0,43.00,14,1,1,NULL,NULL,NULL,'',1),(879,17,NULL,5,5,'558','','','','','','','',1,'',0,0,0,1579613362,1579613381,NULL,NULL,0,43.00,14,1,1,NULL,NULL,NULL,'',1),(880,17,NULL,5,5,'560','','','','','','','',1,'',0,0,0,1579613470,1579613487,NULL,NULL,0,43.00,14,1,1,NULL,NULL,NULL,'',1),(881,17,NULL,5,5,'561','','','','','','','',1,'',0,0,0,1579613581,1579613597,NULL,NULL,0,73.40,14,1,1,NULL,NULL,NULL,'',1),(882,17,NULL,5,5,'566','','','','','','','',1,'',0,0,0,1579613639,1579613659,NULL,NULL,0,41.50,14,1,1,NULL,NULL,NULL,'',1),(883,15,NULL,1,1,'187','','','','','','','',1,'',0,0,0,1579615000,1579615011,NULL,NULL,0,62.90,6,1,1,NULL,NULL,NULL,'',1),(884,15,NULL,1,1,'198-Б','','','','','','','',1,'',0,0,0,1579615047,1579615061,NULL,NULL,0,50.40,6,1,1,NULL,NULL,NULL,'',1),(885,15,NULL,4,4,'499-И','','','','','','','',1,'',0,0,0,1579615128,1579615170,NULL,NULL,2,60.20,6,1,1,NULL,NULL,NULL,'',1),(886,15,NULL,4,4,'498-И','','','','','','','',1,'',0,0,0,1579615208,1579615244,NULL,NULL,0,63.80,6,1,1,NULL,NULL,NULL,'',1),(887,15,NULL,2,2,'299-Г','','','','','','','',1,'',0,0,0,1579615310,1579615321,NULL,NULL,0,57.60,6,1,1,NULL,NULL,NULL,'',1),(888,15,NULL,2,2,'298-И','','','','','','','',1,'',0,0,0,1579615365,1579615377,NULL,NULL,0,59.50,6,1,1,NULL,NULL,NULL,'',1),(889,15,NULL,3,3,'399-П','','','','','','','',1,'',0,0,0,1579615415,1579615429,NULL,NULL,0,78.00,6,1,1,NULL,NULL,NULL,'',1),(890,2,5,2,2,'Г220','','','','','','','',1,'',0,0,0,1579682338,1579686045,NULL,NULL,1,52.40,29,1,1,NULL,NULL,NULL,'',1),(891,2,5,2,2,'Г268','','','','','','','',1,'',0,0,0,1579682560,1579686055,NULL,NULL,1,33.80,29,1,1,NULL,NULL,NULL,'',1),(892,2,5,2,2,'Г270','','','','','','','',1,'',0,0,0,1579682604,1579686064,NULL,NULL,2,32.70,29,1,1,NULL,NULL,NULL,'',1),(893,2,4,1,1,'В3','','','','','','','',1,'',0,0,0,1579682956,1579686076,NULL,NULL,1,284.00,31,1,1,NULL,NULL,NULL,'',1),(894,2,4,1,1,'В4','','','','','','','',1,'',0,0,0,1579683202,1579686084,NULL,NULL,1,175.00,31,1,1,NULL,NULL,NULL,'',1),(895,2,4,1,1,'В5','','','','','','','',1,'',0,0,0,1579683249,1579686093,NULL,NULL,1,175.00,31,1,1,NULL,NULL,NULL,'',1),(896,2,7,8,8,'Е834','','','','','','','',1,'',0,0,0,1579683397,1579686103,NULL,NULL,1,75.00,31,1,1,NULL,NULL,NULL,'',1),(897,2,2,6,6,'А619','','','','','','','',1,'',0,0,0,1579683455,1579686111,NULL,NULL,1,70.00,31,1,1,NULL,NULL,NULL,'',1),(898,2,5,7,7,'Г702','','','','','','','',1,'',0,0,0,1579683507,1579686121,NULL,NULL,1,78.00,31,1,1,NULL,NULL,NULL,'',1),(899,2,5,8,8,'Г802','','','','','','','',1,'',0,0,0,1579683554,1579686130,NULL,NULL,1,78.00,31,1,1,NULL,NULL,NULL,'',1),(900,2,7,7,7,'Е740','','','','','','','',1,'',0,0,0,1579683622,1579686138,NULL,NULL,1,105.00,31,1,1,NULL,NULL,NULL,'',1),(901,2,2,6,6,'А617','','','','','','','',1,'',0,0,0,1579683695,1579686148,NULL,NULL,1,70.00,31,1,1,NULL,NULL,NULL,'',1),(902,2,7,7,7,'Е722','','','','','','','',1,'',0,0,0,1579683752,1579686160,NULL,NULL,1,50.00,31,1,1,NULL,NULL,NULL,'',1),(903,2,7,7,7,'Е724','','','','','','','',1,'',0,0,0,1579683786,1579686167,NULL,NULL,2,50.00,31,1,1,NULL,NULL,NULL,'',1),(904,2,7,7,7,'Е727','','','','','','','',1,'',0,0,0,1579683824,1579686177,NULL,NULL,1,50.00,31,1,1,NULL,NULL,NULL,'',1),(905,2,7,7,7,'Е735','','','','','','','',1,'',0,0,0,1579683861,1579686183,NULL,NULL,1,50.00,31,1,1,NULL,NULL,NULL,'',1),(906,2,5,6,6,'Г610','','','','','','','',1,'',0,0,0,1579683902,1579686193,NULL,NULL,1,50.00,31,1,1,NULL,NULL,NULL,'',1),(907,2,5,6,6,'Г608','','','','','','','',1,'',0,0,0,1579683936,1579686207,NULL,NULL,1,50.00,31,1,1,NULL,NULL,NULL,'',1),(908,2,5,7,7,'Г707','','','','','','','',1,'',0,0,0,1579684119,1579686216,NULL,NULL,1,50.00,31,1,1,NULL,NULL,NULL,'',1),(909,2,5,7,7,'Г709','','','','','','','',1,'',0,0,0,1579684154,1579686223,NULL,NULL,1,50.00,31,1,1,NULL,NULL,NULL,'',1),(910,2,5,7,7,'Г715','','','','','','','',1,'',0,0,0,1579684193,1579686232,NULL,NULL,1,50.00,31,1,1,NULL,NULL,NULL,'',1),(911,2,5,7,7,'Г716','','','','','','','',1,'',0,0,0,1579684231,1579686264,NULL,NULL,1,50.00,31,1,1,NULL,NULL,NULL,'',1),(912,2,5,7,7,'Г718','','','','','','','',1,'',0,0,0,1579684271,1579686271,NULL,NULL,1,50.00,31,1,1,NULL,NULL,NULL,'',1),(913,2,5,8,8,'Г807','','','','','','','',1,'',0,0,0,1579684303,1579686281,NULL,NULL,1,50.00,31,1,1,NULL,NULL,NULL,'',1),(914,2,5,8,8,'Г809','','','','','','','',1,'',0,0,0,1579684340,1579686289,NULL,NULL,1,50.00,31,1,1,NULL,NULL,NULL,'',1),(915,2,5,8,8,'Г817','','','','','','','',1,'',0,0,0,1579684371,1579686344,NULL,NULL,1,50.00,31,1,1,NULL,NULL,NULL,'',1),(916,2,5,8,8,'Г818','','','','','','','',1,'',0,0,0,1579684402,1579686351,NULL,NULL,1,50.00,31,1,1,NULL,NULL,NULL,'',1),(917,2,5,8,8,'Г820','','','','','','','',1,'',0,0,0,1579684437,1579686359,NULL,NULL,1,50.00,31,1,1,NULL,NULL,NULL,'',1),(918,2,7,7,7,'Е737','','','','','','','',1,'',0,0,0,1579684480,1579686371,NULL,NULL,1,50.00,31,1,1,NULL,NULL,NULL,'',1),(919,2,7,7,7,'Е706','','','','','','','',1,'',0,0,0,1579684588,1579686380,NULL,NULL,1,32.00,31,1,1,NULL,NULL,NULL,'',1),(920,2,5,6,6,'Г604','','','','','','','',1,'',0,0,0,1579684629,1579686387,NULL,NULL,1,25.00,31,1,1,NULL,NULL,NULL,'',1),(921,2,5,6,6,'Г605','','','','','','','',1,'',0,0,0,1579684671,1579686395,NULL,NULL,1,25.00,31,1,1,NULL,NULL,NULL,'',1),(922,2,5,7,7,'Г704','','','','','','','',1,'',0,0,0,1579684705,1579686402,NULL,NULL,1,25.00,31,1,1,NULL,NULL,NULL,'',1),(923,2,5,8,8,'Г804','','','','','','','',1,'',0,0,0,1579684738,1579686411,NULL,NULL,1,25.00,31,1,1,NULL,NULL,NULL,'',1),(924,2,5,6,6,'Г648','','','','','','','',1,'',0,0,0,1579684781,1579686423,NULL,NULL,1,32.00,31,1,1,NULL,NULL,NULL,'',1),(925,2,5,6,6,'Г647','','','','','','','',1,'',0,0,0,1579684814,1579686432,NULL,NULL,1,32.00,31,1,1,NULL,NULL,NULL,'',1),(926,2,3,3,3,'Б323','','','','','','','',1,'',0,0,0,1579684851,1579686441,NULL,NULL,1,74.00,31,1,1,NULL,NULL,NULL,'',1),(927,2,3,3,3,'Б326','','','','','','','',1,'',0,0,0,1579684885,1579686447,NULL,NULL,1,74.00,31,1,1,NULL,NULL,NULL,'',1),(928,2,2,7,7,'А717','','','','','','','',1,'',0,0,0,1579685636,1579686457,NULL,NULL,1,70.00,31,1,1,NULL,NULL,NULL,'',1),(929,2,7,8,8,'Е831','','','','','','','',1,'',0,0,0,1579685753,1579686466,NULL,NULL,1,50.00,31,1,1,NULL,NULL,NULL,'',1),(930,2,2,7,7,'А716','','','','','','','',1,'',0,0,0,1579686505,1579686513,NULL,NULL,0,68.00,31,1,1,NULL,NULL,NULL,'',1),(931,2,2,7,7,'А718','','','','','','','',1,'',0,0,0,1579686540,1579686550,NULL,NULL,0,68.00,31,1,1,NULL,NULL,NULL,'',1),(932,21,NULL,1,1,'5 ЛИК','','','','','','','',1,'',0,0,0,1579688025,1579688038,NULL,NULL,0,40.20,5,1,1,NULL,NULL,NULL,'',1),(933,21,NULL,1,1,'','Люкс','','','','','','',1,'',0,0,0,1579688076,1579688086,NULL,NULL,0,40.60,5,1,1,NULL,NULL,NULL,'',1),(934,21,NULL,1,1,'','НОВАЯ','','','','','','',1,'',0,0,0,1579688128,1579688137,NULL,NULL,0,41.80,5,1,1,NULL,NULL,NULL,'',1),(935,20,NULL,1,1,'','Оранжерейный корпус','','','','','','',1,'',0,0,0,1579688309,1579688391,NULL,NULL,1,124.50,5,1,1,NULL,NULL,NULL,'',1),(936,20,NULL,1,1,'106','','','','','','','',1,'',0,0,0,1579688362,1579688362,NULL,NULL,0,75.80,5,1,1,NULL,NULL,NULL,'',1),(937,18,9,2,2,'252','','','','','','','',1,'',0,0,0,1579689675,1579689685,NULL,NULL,0,129.80,10,1,1,NULL,NULL,NULL,'',1),(938,18,11,2,2,'208','','','','','','','',1,'',0,0,0,1579689715,1579689728,NULL,NULL,0,32.00,10,1,1,NULL,NULL,NULL,'',1),(939,18,11,2,2,'209','','','','','','','',1,'',0,0,0,1579689858,1579689871,NULL,NULL,0,65.50,10,1,1,NULL,NULL,NULL,'',1),(940,18,11,2,2,'217','','','','','','','',1,'',0,0,0,1579689902,1579689914,NULL,NULL,0,48.50,10,1,1,NULL,NULL,NULL,'',1),(941,18,11,2,2,'273','','','','','','','',1,'',0,0,0,1579689940,1579689954,NULL,NULL,0,32.00,10,1,1,NULL,NULL,NULL,'',1),(942,18,11,2,2,'274','','','','','','','',1,'',0,0,0,1579689983,1579689998,NULL,NULL,0,31.00,10,1,1,NULL,NULL,NULL,'',1),(943,18,13,1,1,'127','','','','','','','',1,'',0,0,0,1579690027,1579690048,NULL,NULL,0,99.00,10,1,1,NULL,NULL,NULL,'',1),(944,18,13,2,2,'203','','','','','','','',1,'',0,0,0,1579690588,1579690601,NULL,NULL,0,31.00,10,1,1,NULL,NULL,NULL,'',1),(945,18,13,2,2,'277','','','','','','','',1,'',0,0,0,1579690819,1579690831,NULL,NULL,0,99.00,10,1,1,NULL,NULL,NULL,'',1),(946,18,13,3,3,'303','','','','','','','',1,'',0,0,0,1579690870,1579690886,NULL,NULL,0,32.00,10,1,1,NULL,NULL,NULL,'',1),(947,18,13,3,3,'305','','','','','','','',1,'',0,0,0,1579690922,1579690946,NULL,NULL,0,31.00,10,1,1,NULL,NULL,NULL,'',1),(948,18,13,3,3,'367','','','','','','','',1,'',0,0,0,1579690988,1579690999,NULL,NULL,0,50.00,10,1,1,NULL,NULL,NULL,'',1),(949,18,NULL,3,3,'370','','','','','','','',1,'',0,0,0,1579691074,1579691084,NULL,NULL,0,99.00,10,1,1,NULL,NULL,NULL,'',1),(950,19,NULL,1,1,'101','','','','','','','',1,'',0,0,0,1579691130,1579691146,NULL,NULL,0,24.70,10,1,1,NULL,NULL,NULL,'',1),(951,19,NULL,1,1,'101а','','','','','','','',1,'',0,0,0,1579691169,1579691179,NULL,NULL,0,23.10,10,1,1,NULL,NULL,NULL,'',1),(952,19,NULL,1,1,'102','','','','','','','',1,'',0,0,0,1579691214,1579691239,NULL,NULL,0,24.80,10,1,1,NULL,NULL,NULL,'',1),(953,19,NULL,1,1,'103','','','','','','','',1,'',0,0,0,1579691269,1579691284,NULL,NULL,0,23.00,10,1,1,NULL,NULL,NULL,'',1),(954,19,NULL,2,2,'201','','','','','','','',1,'',0,0,0,1579691310,1579691326,NULL,NULL,0,70.00,10,1,1,NULL,NULL,NULL,'',1),(955,19,NULL,2,2,'213','','','','','','','',1,'',0,0,0,1579691359,1579691372,NULL,NULL,0,34.60,10,1,1,NULL,NULL,NULL,'',1),(956,19,NULL,2,2,'216','','','','','','','',1,'',0,0,0,1579691511,1579691529,NULL,NULL,0,31.10,10,1,1,NULL,NULL,NULL,'',1),(957,19,NULL,2,2,'209','','','','','','','',1,'',0,0,0,1579691614,1579691642,NULL,NULL,0,54.40,10,1,1,NULL,NULL,NULL,'',1),(958,19,NULL,2,2,'218','','','','','','','',1,'',0,0,0,1579691670,1579691683,NULL,NULL,0,54.60,10,1,1,NULL,NULL,NULL,'',1),(959,2,7,1,1,'101','','','','','','','',1,'',0,0,0,1579691757,1579691767,NULL,NULL,0,32.50,11,1,1,NULL,NULL,NULL,'',1),(960,2,7,1,1,'102','','','','','','','',1,'',0,0,0,1579691812,1579693220,NULL,NULL,1,32.50,11,1,1,NULL,NULL,NULL,'',1),(961,2,7,1,1,'103','','','','','','','',1,'',0,0,0,1579692521,1579693238,NULL,NULL,1,33.70,11,1,1,NULL,NULL,NULL,'',1),(962,2,7,1,1,'106','','','','','','','',1,'',0,0,0,1579692554,1579693265,NULL,NULL,1,32.90,11,1,1,NULL,NULL,NULL,'',1),(963,2,7,1,1,'107','','','','','','','',1,'',0,0,0,1579692599,1579693273,NULL,NULL,1,32.10,11,1,1,NULL,NULL,NULL,'',1),(964,2,7,1,1,'108','','','','','','','',1,'',0,0,0,1579692966,1579693281,NULL,NULL,1,32.10,11,1,1,NULL,NULL,NULL,'',1),(965,2,7,1,1,'109','','','','','','','',1,'',0,0,0,1579693000,1579693289,NULL,NULL,1,32.10,11,1,1,NULL,NULL,NULL,'',1),(966,2,7,1,1,'153','','','','','','','',1,'',0,0,0,1579693060,1579693299,NULL,NULL,1,21.80,11,1,1,NULL,NULL,NULL,'',1),(967,2,7,2,2,'201','','','','','','','',1,'',0,0,0,1579693099,1579693338,NULL,NULL,1,32.50,11,1,1,NULL,NULL,NULL,'',1),(968,2,7,2,2,'202','','','','','','','',1,'',0,0,0,1579693536,1579693547,NULL,NULL,0,32.50,11,1,1,NULL,NULL,NULL,'',1),(969,2,7,2,2,'203','','','','','','','',1,'',0,0,0,1579693663,1579694106,NULL,NULL,1,33.70,11,1,1,NULL,NULL,NULL,'',1),(970,2,7,2,2,'215','','','','','','','',1,'',0,0,0,1579693918,1579694114,NULL,NULL,1,31.20,11,1,1,NULL,NULL,NULL,'',1),(971,2,7,2,2,'216','','','','','','','',1,'',0,0,0,1579693967,1579694123,NULL,NULL,1,26.80,11,1,1,NULL,NULL,NULL,'',1),(972,2,7,5,5,'502','','','','','','','',1,'',0,0,0,1579694027,1579694130,NULL,NULL,1,30.90,11,1,1,NULL,NULL,NULL,'',1),(973,2,7,5,5,'504','','','','','','','',1,'',0,0,0,1579694078,1579694087,NULL,NULL,0,48.20,11,1,1,NULL,NULL,NULL,'',1),(974,2,7,5,5,'507','','','','','','','',1,'',0,0,0,1579694166,1579694189,NULL,NULL,0,46.20,11,1,1,NULL,NULL,NULL,'',1),(975,2,7,5,5,'509','','','','','','','',1,'',0,0,0,1579694225,1579694240,NULL,NULL,0,30.20,11,1,1,NULL,NULL,NULL,'',1),(976,2,7,5,5,'510','','','','','','','',1,'',0,0,0,1579694264,1579694432,NULL,NULL,2,31.40,11,1,1,NULL,NULL,NULL,'',1),(977,2,7,5,5,'511','','','','','','','',1,'',0,0,0,1579694465,1579694479,NULL,NULL,0,30.10,11,1,1,NULL,NULL,NULL,'',1),(978,2,NULL,5,5,'527','','','','','','','',1,'',0,0,0,1579694601,1579694611,NULL,NULL,0,24.80,11,1,1,NULL,NULL,NULL,'',1),(979,2,NULL,5,5,'528','','','','','','','',1,'',0,0,0,1579694649,1579694664,NULL,NULL,0,22.40,11,1,1,NULL,NULL,NULL,'',1),(980,2,2,6,6,'610','','','','','','','',1,'',0,0,0,1579694700,1579694713,NULL,NULL,0,31.70,11,1,1,NULL,NULL,NULL,'',1),(981,2,7,6,6,'612','','','','','','','',1,'',0,0,0,1579695117,1579695156,NULL,NULL,2,30.80,11,1,1,NULL,NULL,NULL,'',1),(982,2,7,6,6,'','613','','','','','','',1,'',0,0,0,1579695189,1579695198,NULL,NULL,0,15.70,11,1,1,NULL,NULL,NULL,'',1),(983,2,7,6,6,'614','','','','','','','',1,'',0,0,0,1579695232,1579695240,NULL,NULL,0,46.50,11,1,1,NULL,NULL,NULL,'',1),(984,2,7,1,1,'156','','','','','','','',1,'',0,0,0,1579695260,1579695269,NULL,NULL,0,50.00,11,1,1,NULL,NULL,NULL,'',1),(985,2,7,5,5,'523','','','','','','','',1,'',0,0,0,1579695293,1579695302,NULL,NULL,0,50.30,11,1,1,NULL,NULL,NULL,'',1),(986,2,7,6,6,'625','','','','','','','',1,'',0,0,0,1579695422,1579695437,NULL,NULL,0,44.70,11,1,1,NULL,NULL,NULL,'',1),(987,2,NULL,6,6,'629','','','','','','','',1,'',0,0,0,1579695462,1579695469,NULL,NULL,0,49.50,11,1,1,NULL,NULL,NULL,'',1),(988,2,7,2,2,'225','','','','','','','',1,'',0,0,0,1579695511,1579695522,NULL,NULL,0,46.30,11,1,1,NULL,NULL,NULL,'',1),(989,2,7,2,2,'229','','','','','','','',1,'',0,0,0,1579695708,1579695717,NULL,NULL,0,54.00,11,1,1,NULL,NULL,NULL,'',1),(990,2,7,2,2,'232','','','','','','','',1,'',0,0,0,1579695741,1579695749,NULL,NULL,0,49.70,11,1,1,NULL,NULL,NULL,'',1),(991,2,7,2,2,'233','','','','','','','',1,'',0,0,0,1579695772,1579695780,NULL,NULL,0,50.20,11,1,1,NULL,NULL,NULL,'',1),(992,2,7,2,2,'235','','','','','','','',1,'',0,0,0,1579695800,1579695809,NULL,NULL,0,50.80,11,1,1,NULL,NULL,NULL,'',1),(993,2,7,2,2,'250','','','','','','','',1,'',0,0,0,1579695835,1579695843,NULL,NULL,0,52.00,11,1,1,NULL,NULL,NULL,'',1),(994,2,7,5,5,'526','','','','','','','',1,'',0,0,0,1579695888,1579695896,NULL,NULL,0,50.40,11,1,1,NULL,NULL,NULL,'',1),(995,2,7,5,5,'530','','','','','','','',1,'',0,0,0,1579695920,1579695928,NULL,NULL,0,51.00,11,1,1,NULL,NULL,NULL,'',1),(996,2,7,5,5,'544','','','','','','','',1,'',0,0,0,1579695948,1579695956,NULL,NULL,0,52.00,11,1,1,NULL,NULL,NULL,'',1),(997,2,7,6,6,'623','','','','','','','',1,'',0,0,0,1579695986,1579695997,NULL,NULL,0,51.60,11,1,1,NULL,NULL,NULL,'',1),(998,2,7,1,1,'150','','','','','','','',1,'',0,0,0,1579696017,1579696029,NULL,NULL,0,82.90,11,1,1,NULL,NULL,NULL,'',1),(999,2,7,2,2,'237','','','','','','','',1,'',0,0,0,1579696064,1579696073,NULL,NULL,0,56.30,11,1,1,NULL,NULL,NULL,'',1),(1000,2,7,6,6,'621','','','','','','','',1,'',0,0,0,1579696106,1579696117,NULL,NULL,0,101.20,11,1,1,NULL,NULL,NULL,'',1),(1001,2,7,2,2,'206','','','','','','','',1,'',0,0,0,1579696136,1579696144,NULL,NULL,0,32.90,11,1,1,NULL,NULL,NULL,'',1),(1002,2,7,2,2,'207','','','','','','','',1,'',0,0,0,1579696166,1579696173,NULL,NULL,0,32.10,11,1,1,NULL,NULL,NULL,'',1),(1003,2,7,2,2,'210','','','','','','','',1,'',0,0,0,1579696193,1579696200,NULL,NULL,0,31.50,11,1,1,NULL,NULL,NULL,'',1),(1004,2,7,2,2,'211','','','','','','','',1,'',0,0,0,1579696220,1579696227,NULL,NULL,0,30.40,11,1,1,NULL,NULL,NULL,'',1),(1005,2,7,2,2,'218','','','','','','','',1,'',0,0,0,1579696244,1579696252,NULL,NULL,0,47.50,11,1,1,NULL,NULL,NULL,'',1),(1006,2,7,2,2,'219','','','','','','','',1,'',0,0,0,1579696272,1579696279,NULL,NULL,0,60.40,11,1,1,NULL,NULL,NULL,'',1),(1007,2,7,2,2,'253','','','','','','','',1,'',0,0,0,1579696311,1579696320,NULL,NULL,0,105.60,11,1,1,NULL,NULL,NULL,'',1),(1008,2,7,2,2,'255','','','','','','','',1,'',0,0,0,1579696343,1579696351,NULL,NULL,0,81.30,11,1,1,NULL,NULL,NULL,'',1),(1009,2,6,1,2,'Д-1','','','','','','','',1,'',0,0,0,1579696385,1579696394,NULL,NULL,0,145.00,11,1,1,NULL,NULL,NULL,'',1),(1010,2,6,1,2,'Д-5','','','','','','','',1,'',0,0,0,1579696418,1579696500,NULL,NULL,1,192.00,11,1,1,NULL,NULL,NULL,'',1),(1011,2,6,1,2,'Д-4','','','','','','','',1,'',0,0,0,1579696457,1579696466,NULL,NULL,0,375.10,11,1,1,NULL,NULL,NULL,'',1),(1012,17,NULL,5,5,'516','','','','','','','',1,'',0,0,0,1579775223,1579775459,NULL,NULL,0,88.40,14,1,1,NULL,NULL,NULL,'',1),(1013,3,NULL,6,6,'614','','','','','','','',1,'',0,0,0,1579775262,1579775275,NULL,NULL,0,10.50,28,1,1,NULL,NULL,NULL,'',1),(1014,17,NULL,5,5,'528','','','','','','','',1,'',0,0,0,1579775521,1579775551,NULL,NULL,0,40.60,14,1,1,NULL,NULL,NULL,'',1),(1015,17,NULL,5,5,'544','','','','','','','',1,'',0,0,0,1579775601,1579775628,NULL,NULL,0,40.40,14,1,1,NULL,NULL,NULL,'',1),(1016,2,7,3,3,'359it','','','','','','','',1,'',0,0,0,1579775926,1579775940,NULL,NULL,0,81.50,13,1,1,NULL,NULL,NULL,'',1),(1017,2,5,2,2,'г239','','','','','','','',1,'',0,0,0,1579775993,1579776954,NULL,NULL,1,50.00,13,1,1,NULL,NULL,NULL,'',1),(1018,2,5,2,2,'г243','','','','','','','',1,'',0,0,0,1579776052,1579776986,NULL,NULL,1,54.50,13,1,1,NULL,NULL,NULL,'',1),(1019,2,5,2,2,'г255','','','','','','','',1,'',0,0,0,1579776704,1579776717,NULL,NULL,0,54.80,13,1,1,NULL,NULL,NULL,'',1),(1020,2,5,3,3,'г307it','','','','','','','',1,'',0,0,0,1579776755,1579777008,NULL,NULL,1,50.30,13,1,1,NULL,NULL,NULL,'',1),(1021,2,5,6,6,'Г622','','','','','','','',1,'',0,0,0,1579776785,1579776941,NULL,NULL,1,20.00,28,1,1,NULL,NULL,NULL,'',1),(1022,2,5,3,3,'г309it','','','','','','','',1,'',0,0,0,1579776802,1579777031,NULL,NULL,1,53.00,13,1,1,NULL,NULL,NULL,'',1),(1023,2,5,6,6,'Г625','','','','','','','',1,'мультимедийная',0,0,0,1579776864,1579776974,NULL,NULL,0,20.00,28,1,1,NULL,NULL,NULL,'',1),(1024,2,5,6,6,'Г627','','','','','','','',1,'',0,0,0,1579777007,1579777016,NULL,NULL,0,20.00,28,1,1,NULL,NULL,NULL,'',1),(1025,2,5,6,6,'Г630','','','','','','','',1,'',0,0,0,1579777053,1579777064,NULL,NULL,0,18.60,28,1,1,NULL,NULL,NULL,'',1),(1026,2,5,5,5,'г505','','','','','','','',1,'',0,0,0,1579777071,1579777082,NULL,NULL,0,48.00,13,1,1,NULL,NULL,NULL,'',1),(1027,2,5,6,6,'Г636','','','','','','','',1,'',0,0,0,1579777105,1579777115,NULL,NULL,0,24.00,28,1,1,NULL,NULL,NULL,'',1),(1028,2,5,5,5,'г510it','','','','','','','',1,'',0,0,0,1579784964,1579784985,NULL,NULL,0,48.00,13,1,1,NULL,NULL,NULL,'',1),(1029,2,5,5,5,'г518it','','','','','','','',1,'',0,0,0,1579785563,1579785716,NULL,NULL,1,50.00,13,1,1,NULL,NULL,NULL,'',1),(1030,2,5,5,5,'г522','','','','','','','',1,'',0,0,0,1579785607,1579785700,NULL,NULL,1,50.00,13,1,1,NULL,NULL,NULL,'',1),(1031,2,5,5,5,'г524','','','','','','','',1,'',0,0,0,1579785662,1579785677,NULL,NULL,0,50.00,13,1,1,NULL,NULL,NULL,'',1),(1032,2,5,5,5,'г531','','','','','','','',1,'',0,0,0,1579785757,1579785773,NULL,NULL,0,50.00,13,1,1,NULL,NULL,NULL,'',1),(1033,2,5,5,5,'г557','','','','','','','',1,'',0,0,0,1579785820,1579785832,NULL,NULL,0,32.00,13,1,1,NULL,NULL,NULL,'',1),(1034,2,7,3,3,'е335it','','','','','','','',1,'',0,0,0,1579786035,1579786080,NULL,NULL,1,50.60,13,1,1,NULL,NULL,NULL,'',1),(1035,2,7,3,3,'е349it','','','','','','','',1,'',0,0,0,1579786117,1579786129,NULL,NULL,0,53.00,13,1,1,NULL,NULL,NULL,'',1),(1036,2,NULL,3,3,'е355it','','','','','','','',1,'',0,0,0,1579786175,1579786188,NULL,NULL,0,105.80,13,1,1,NULL,NULL,NULL,'',1),(1037,2,5,3,3,'г259','','','','','','','',1,'',0,0,0,1579786221,1579786235,NULL,NULL,0,31.00,13,1,1,NULL,NULL,NULL,'',1),(1038,2,5,2,2,'г264','','','','','','','',1,'',0,0,0,1579786284,1579786323,NULL,NULL,0,31.70,13,1,1,NULL,NULL,NULL,'',1),(1039,2,5,2,2,'г265','','','','','','','',1,'',0,0,0,1579786361,1579786376,NULL,NULL,0,32.10,13,1,1,NULL,NULL,NULL,'',1),(1040,2,5,2,2,'г266','','','','','','','',1,'',0,0,0,1579786508,1579786521,NULL,NULL,0,32.10,13,1,1,NULL,NULL,NULL,'',1),(1041,2,5,2,2,'г267','','','','','','','',1,'',0,0,0,1579786556,1579786568,NULL,NULL,0,39.30,13,1,1,NULL,NULL,NULL,'',1),(1042,2,5,3,3,'г318','','','','','','','',1,'',0,0,0,1579786599,1579786613,NULL,NULL,0,15.80,13,1,1,NULL,NULL,NULL,'',1),(1043,2,5,3,3,'г319','','','','','','','',1,'',0,0,0,1579786652,1579786663,NULL,NULL,0,15.80,13,1,1,NULL,NULL,NULL,'',1),(1044,2,5,3,3,'г344it','','','','','','','',1,'',0,0,0,1579786702,1579786720,NULL,NULL,0,29.00,13,1,1,NULL,NULL,NULL,'',1),(1045,2,5,4,4,'г345it','','','','','','','',1,'',0,0,0,1579786752,1579786770,NULL,NULL,0,32.00,13,1,1,NULL,NULL,NULL,'',1),(1046,2,5,3,3,'г354it','','','','','','','',1,'',0,0,0,1579786803,1579786815,NULL,NULL,0,29.70,13,1,1,NULL,NULL,NULL,'',1),(1047,2,5,5,5,'г504','','','','','','','',1,'',0,0,0,1579786847,1579786859,NULL,NULL,0,50.00,13,1,1,NULL,NULL,NULL,'',1),(1048,2,5,5,5,'г508','','','','','','','',1,'',0,0,0,1579786887,1579786900,NULL,NULL,0,30.00,13,1,1,NULL,NULL,NULL,'',1),(1049,2,5,5,5,'г553','','','','','','','',1,'',0,0,0,1579786927,1579787139,NULL,NULL,1,16.00,13,1,1,NULL,NULL,NULL,'',1),(1050,2,5,5,5,'г554','','','','','','','',1,'',0,0,0,1579786971,1579787178,NULL,NULL,2,16.00,13,1,1,NULL,NULL,NULL,'',1),(1051,2,5,2,2,'г234','','','','','','','',1,'',0,0,0,1579787219,1579787238,NULL,NULL,0,79.50,13,1,1,NULL,NULL,NULL,'',1),(1052,2,5,2,2,'г236','','','','','','','',1,'',0,0,0,1579787271,1579787283,NULL,NULL,0,50.00,13,1,1,NULL,NULL,NULL,'',1),(1053,2,5,2,2,'г559','','','','','','','',1,'',0,0,0,1579787312,1579787328,NULL,NULL,0,16.00,13,1,1,NULL,NULL,NULL,'',1),(1054,2,5,3,3,'г342','','','','','','','',1,'',0,0,0,1579787359,1579787376,NULL,NULL,0,97.00,13,1,1,NULL,NULL,NULL,'',1),(1055,2,5,3,3,'г302','','','','','','','',1,'',0,0,0,1579787407,1579787418,NULL,NULL,0,81.80,13,1,1,NULL,NULL,NULL,'',1),(1056,2,5,2,2,'г203','','','','','','','',1,'',0,0,0,1579787445,1579787458,NULL,NULL,0,105.70,13,1,1,NULL,NULL,NULL,'',1),(1057,24,NULL,2,2,'208','','','','','','','',1,'',0,0,0,1580199465,1580199486,NULL,NULL,0,141.13,20,1,1,NULL,NULL,NULL,'',1),(1058,23,NULL,5,5,'536','','','','','','','',1,'',0,0,0,1580199577,1580199590,NULL,NULL,0,50.50,5,1,1,NULL,NULL,NULL,'',1),(1059,24,NULL,2,2,'212','','','','','','','',1,'',0,0,0,1580199647,1580199685,NULL,NULL,0,23.35,20,1,1,NULL,NULL,NULL,'',1),(1060,19,17,2,2,'226','','','','','','','',1,'',0,0,0,1580199676,1580199714,NULL,NULL,0,30.20,10,1,1,NULL,NULL,NULL,'',1),(1061,22,14,2,2,'241','','','','','','','',1,'',0,0,0,1580199686,1580199697,NULL,NULL,0,66.80,15,1,1,NULL,NULL,NULL,'',1),(1062,22,NULL,2,2,'242','','','','','','','',1,'',0,0,0,1580199727,1580199740,NULL,NULL,0,66.80,15,1,1,NULL,NULL,NULL,'',1),(1063,22,NULL,2,2,'243','','','','','','','',1,'',0,0,0,1580199768,1580199777,NULL,NULL,0,65.00,15,1,1,NULL,NULL,NULL,'',1),(1064,24,NULL,2,2,'214','','','','','','','',1,'',0,0,0,1580199769,1580199788,NULL,NULL,0,49.95,20,1,1,NULL,NULL,NULL,'',1),(1065,22,14,2,2,'244','','','','','','','',1,'',0,0,0,1580199799,1580199808,NULL,NULL,0,65.00,15,1,1,NULL,NULL,NULL,'',1),(1066,22,NULL,4,4,'416А','','','','','','','',1,'',0,0,0,1580199833,1580205669,NULL,NULL,1,54.10,15,1,1,NULL,NULL,NULL,'',1),(1067,24,NULL,2,2,'215','','','','','','','',1,'',0,0,0,1580199863,1580199883,NULL,NULL,0,17.51,20,1,1,NULL,NULL,NULL,'',1),(1068,22,NULL,4,4,'417','','','','','','','',1,'',0,0,0,1580199868,1580199879,NULL,NULL,0,53.80,15,1,1,NULL,NULL,NULL,'',1),(1069,22,14,4,4,'418А','','','','','','','',1,'',0,0,0,1580199912,1580205649,NULL,NULL,1,52.80,15,1,1,NULL,NULL,NULL,'',1),(1070,22,NULL,5,5,'512','','','','','','','',1,'',0,0,0,1580199950,1580199962,NULL,NULL,0,54.10,15,1,1,NULL,NULL,NULL,'',1),(1071,22,14,5,5,'513А','','','','','','','',1,'',0,0,0,1580199988,1580205687,NULL,NULL,1,53.80,15,1,1,NULL,NULL,NULL,'',1),(1072,24,NULL,2,2,'216','','','','','','','',1,'',0,0,0,1580200019,1580200052,NULL,NULL,0,49.95,20,1,1,NULL,NULL,NULL,'',1),(1073,22,14,5,5,'514А','','','','','','','',1,'',0,0,0,1580200023,1580205702,NULL,NULL,1,52.80,15,1,1,NULL,NULL,NULL,'',1),(1074,24,NULL,2,2,'218','','','','','','','',1,'',0,0,0,1580200159,1580200177,NULL,NULL,0,49.87,20,1,1,NULL,NULL,NULL,'',1),(1075,22,15,1,1,'111','','','','','','','',1,'',0,0,0,1580200357,1580201019,NULL,NULL,1,55.90,15,1,1,NULL,NULL,NULL,'',1),(1076,24,NULL,2,2,'220','','','','','','','',1,'',0,0,0,1580200386,1580200405,NULL,NULL,0,23.26,20,1,1,NULL,NULL,NULL,'',1),(1077,22,15,2,2,'201','','','','','','','',1,'',0,0,0,1580200391,1580200408,NULL,NULL,0,41.60,15,1,1,NULL,NULL,NULL,'',1),(1078,22,15,2,2,'202','','','','','','','',1,'',0,0,0,1580200437,1580200446,NULL,NULL,0,35.30,15,1,1,NULL,NULL,NULL,'',1),(1079,24,NULL,2,2,'225','','','','','','','',1,'',0,0,0,1580200443,1580200458,NULL,NULL,0,34.70,20,1,1,NULL,NULL,NULL,'',1),(1080,22,15,2,2,'203','','','','','','','',1,'',0,0,0,1580200471,1580200479,NULL,NULL,0,35.30,15,1,1,NULL,NULL,NULL,'',1),(1081,22,15,2,2,'204','','','','','','','',1,'',0,0,0,1580200503,1580200512,NULL,NULL,0,37.70,15,1,1,NULL,NULL,NULL,'',1),(1082,22,15,2,2,'206','','','','','','','',1,'',0,0,0,1580200537,1580200552,NULL,NULL,0,36.20,15,1,1,NULL,NULL,NULL,'',1),(1083,22,15,2,2,'226','','','','','','','',1,'',0,0,0,1580200572,1580200582,NULL,NULL,0,57.10,15,1,1,NULL,NULL,NULL,'',1),(1084,24,NULL,2,2,'226','','','','','','','',1,'',0,0,0,1580200586,1580200629,NULL,NULL,0,46.75,20,1,1,NULL,NULL,NULL,'',1),(1085,22,15,2,2,'228','','','','','','','',1,'',0,0,0,1580200604,1580200613,NULL,NULL,0,61.10,15,1,1,NULL,NULL,NULL,'',1),(1086,22,15,2,2,'229','','','','','','','',1,'',0,0,0,1580200634,1580200645,NULL,NULL,0,57.10,15,1,1,NULL,NULL,NULL,'',1),(1087,22,15,2,2,'230','','','','','','','',1,'',0,0,0,1580200671,1580200681,NULL,NULL,0,54.20,15,1,1,NULL,NULL,NULL,'',1),(1088,24,NULL,2,2,'228','','','','','','','',1,'',0,0,0,1580200679,1580200707,NULL,NULL,0,80.12,20,1,1,NULL,NULL,NULL,'',1),(1089,22,15,2,2,'231','','','','','','','',1,'',0,0,0,1580200707,1580200717,NULL,NULL,0,44.50,15,1,1,NULL,NULL,NULL,'',1),(1090,22,15,2,2,'234','','','','','','','',1,'',0,0,0,1580200743,1580200753,NULL,NULL,0,52.10,15,1,1,NULL,NULL,NULL,'',1),(1091,24,NULL,2,2,'231','','','','','','','',1,'',0,0,0,1580200774,1580200794,NULL,NULL,0,49.60,20,1,1,NULL,NULL,NULL,'',1),(1092,22,15,3,3,'305','','','','','','','',1,'',0,0,0,1580200782,1580200791,NULL,NULL,0,37.80,15,1,1,NULL,NULL,NULL,'',1),(1093,22,15,3,3,'326','','','','','','','',1,'',0,0,0,1580200816,1580200827,NULL,NULL,0,57.20,15,1,1,NULL,NULL,NULL,'',1),(1094,22,15,3,3,'328','','','','','','','',1,'',0,0,0,1580200847,1580200857,NULL,NULL,0,61.20,15,1,1,NULL,NULL,NULL,'',1),(1095,24,NULL,2,2,'232','','','','','','','',1,'',0,0,0,1580200853,1580200879,NULL,NULL,0,50.04,20,1,1,NULL,NULL,NULL,'',1),(1096,22,15,3,3,'329','','','','','','','',1,'',0,0,0,1580200879,1580200888,NULL,NULL,0,85.20,15,1,1,NULL,NULL,NULL,'',1),(1097,22,15,4,4,'401','','','','','','','',1,'',0,0,0,1580200912,1580200921,NULL,NULL,0,41.60,15,1,1,NULL,NULL,NULL,'',1),(1098,22,15,4,4,'427','','','','','','','',1,'',0,0,0,1580200954,1580200964,NULL,NULL,0,61.00,15,1,1,NULL,NULL,NULL,'',1),(1099,24,NULL,6,6,'606','','','','','','','',1,'',0,0,0,1580200968,1580200982,NULL,NULL,0,55.61,35,1,1,NULL,NULL,NULL,'',1),(1100,24,NULL,2,2,'239','','','','','','','',1,'',0,0,0,1580200991,1580201012,NULL,NULL,0,89.19,20,1,1,NULL,NULL,NULL,'',1),(1101,22,15,4,4,'428','','','','','','','',1,'',0,0,0,1580201047,1580201056,NULL,NULL,0,57.10,15,1,1,NULL,NULL,NULL,'',1),(1102,24,NULL,6,6,'609А','','','','','','','',1,'',0,0,0,1580201064,1580201074,NULL,NULL,0,27.45,35,1,1,NULL,NULL,NULL,'',1),(1103,22,15,4,4,'430','','','','','','','',1,'',0,0,0,1580201077,1580201086,NULL,NULL,0,61.00,15,1,1,NULL,NULL,NULL,'',1),(1104,24,NULL,2,2,'241','','','','','','','',1,'',0,0,0,1580201088,1580201113,NULL,NULL,0,117.01,20,1,1,NULL,NULL,NULL,'',1),(1105,22,15,4,4,'431','','','','','','','',1,'',0,0,0,1580201106,1580201115,NULL,NULL,0,57.10,15,1,1,NULL,NULL,NULL,'',1),(1106,22,15,4,4,'432','','','','','','','',1,'',0,0,0,1580201137,1580201145,NULL,NULL,0,53.30,15,1,1,NULL,NULL,NULL,'',1),(1107,24,NULL,6,6,'609Б','','','','','','','',1,'',0,0,0,1580201158,1580201175,NULL,NULL,0,27.25,35,1,1,NULL,NULL,NULL,'',1),(1108,22,15,4,4,'433','','','','','','','',1,'',0,0,0,1580201166,1580201175,NULL,NULL,0,44.50,15,1,1,NULL,NULL,NULL,'',1),(1109,22,15,4,4,'436','','','','','','','',1,'',0,0,0,1580201198,1580201208,NULL,NULL,0,52.10,15,1,1,NULL,NULL,NULL,'',1),(1110,24,NULL,6,6,'610','','','','','','','',1,'',0,0,0,1580201208,1580201218,NULL,NULL,0,49.95,35,1,1,NULL,NULL,NULL,'',1),(1111,22,15,5,5,'501','','','','','','','',1,'',0,0,0,1580201230,1580201238,NULL,NULL,0,41.60,15,1,1,NULL,NULL,NULL,'',1),(1112,22,15,5,5,'507','','','','','','','',1,'',0,0,0,1580201264,1580201273,NULL,NULL,0,36.20,15,1,1,NULL,NULL,NULL,'',1),(1113,22,15,5,5,'508','','','','','','','',1,'',0,0,0,1580201298,1580201307,NULL,NULL,0,37.70,15,1,1,NULL,NULL,NULL,'',1),(1114,22,15,5,5,'525','','','','','','','',1,'',0,0,0,1580201334,1580201362,NULL,NULL,0,61.00,15,1,1,NULL,NULL,NULL,'',1),(1115,24,NULL,2,2,'240','','','','','','','',1,'',0,0,0,1580201340,1580201368,NULL,NULL,0,17.51,20,1,1,NULL,NULL,NULL,'',1),(1116,22,15,5,5,'526','','','','','','','',1,'',0,0,0,1580201384,1580201393,NULL,NULL,0,57.10,15,1,1,NULL,NULL,NULL,'',1),(1117,22,15,5,5,'528','','','','','','','',1,'',0,0,0,1580201418,1580201428,NULL,NULL,0,61.00,15,1,1,NULL,NULL,NULL,'',1),(1118,22,15,5,5,'529','','','','','','','',1,'',0,0,0,1580201454,1580201464,NULL,NULL,0,57.10,15,1,1,NULL,NULL,NULL,'',1),(1119,24,NULL,2,2,'248','','','','','','','',1,'',0,0,0,1580201461,1580201482,NULL,NULL,0,72.42,20,1,1,NULL,NULL,NULL,'',1),(1120,22,15,5,5,'530','','','','','','','',1,'',0,0,0,1580201485,1580201494,NULL,NULL,0,53.30,15,1,1,NULL,NULL,NULL,'',1),(1121,22,15,5,5,'531','','','','','','','',1,'',0,0,0,1580201514,1580201522,NULL,NULL,0,44.50,15,1,1,NULL,NULL,NULL,'',1),(1122,24,NULL,2,2,'251','','','','','','','',1,'',0,0,0,1580201527,1580201550,NULL,NULL,0,115.04,20,1,1,NULL,NULL,NULL,'',1),(1123,22,15,5,5,'534','','','','','','','',1,'',0,0,0,1580201542,1580201550,NULL,NULL,0,52.10,15,1,1,NULL,NULL,NULL,'',1),(1124,22,15,6,6,'601','','','','','','','',1,'',0,0,0,1580201571,1580201580,NULL,NULL,0,35.30,15,1,1,NULL,NULL,NULL,'',1),(1125,22,15,6,6,'602','','','','','','','',1,'',0,0,0,1580201604,1580201612,NULL,NULL,0,35.30,15,1,1,NULL,NULL,NULL,'',1),(1126,22,15,6,6,'603','','','','','','','',1,'',0,0,0,1580201645,1580201653,NULL,NULL,0,37.60,15,1,1,NULL,NULL,NULL,'',1),(1127,22,15,6,6,'605','','','','','','','',1,'',0,0,0,1580201682,1580201691,NULL,NULL,0,36.20,15,1,1,NULL,NULL,NULL,'',1),(1128,22,15,6,6,'606','','','','','','','',1,'',0,0,0,1580201714,1580201726,NULL,NULL,0,37.70,15,1,1,NULL,NULL,NULL,'',1),(1129,22,15,6,6,'629','','','','','','','',1,'',0,0,0,1580201746,1580201754,NULL,NULL,0,61.80,15,1,1,NULL,NULL,NULL,'',1),(1130,24,NULL,6,6,'611А','','','','','','','',1,'',0,0,0,1580201752,1580201767,NULL,NULL,0,28.00,35,1,1,NULL,NULL,NULL,'',1),(1131,22,15,6,6,'630','','','','','','','',1,'',0,0,0,1580201776,1580201798,NULL,NULL,0,77.40,15,1,1,NULL,NULL,NULL,'',1),(1132,24,NULL,6,6,'','611Б','','','','','','',1,'',0,0,0,1580201801,1580202018,NULL,NULL,0,28.77,35,1,1,NULL,NULL,NULL,'',1),(1133,22,15,6,6,'631','','','','','','','',1,'',0,0,0,1580201835,1580201847,NULL,NULL,0,61.10,15,1,1,NULL,NULL,NULL,'',1),(1134,24,NULL,6,6,'612','','','','','','','',1,'',0,0,0,1580201881,1580201890,NULL,NULL,0,49.95,35,1,1,NULL,NULL,NULL,'',1),(1135,22,15,6,6,'632','','','','','','','',1,'',0,0,0,1580201881,1580201890,NULL,NULL,0,57.20,15,1,1,NULL,NULL,NULL,'',1),(1136,22,15,6,6,'633','','','','','','','',1,'',0,0,0,1580201917,1580201929,NULL,NULL,0,54.30,15,1,1,NULL,NULL,NULL,'',1),(1137,24,NULL,6,6,'614','','','','','','','',1,'',0,0,0,1580201924,1580201935,NULL,NULL,0,49.87,35,1,1,NULL,NULL,NULL,'',1),(1138,24,NULL,6,6,'619','','','','','','','',1,'',0,0,0,1580201967,1580201989,NULL,NULL,0,67.63,35,1,1,NULL,NULL,NULL,'',1),(1139,24,NULL,6,6,'622','','','','','','','',1,'',0,0,0,1580202043,1580202053,NULL,NULL,0,80.12,35,1,1,NULL,NULL,NULL,'',1),(1140,24,NULL,6,6,'626','','','','','','','',1,'',0,0,0,1580202081,1580202092,NULL,NULL,0,67.63,35,1,1,NULL,NULL,NULL,'',1),(1141,24,NULL,6,6,'631','','','','','','','',1,'',0,0,0,1580202139,1580202150,NULL,NULL,0,37.26,35,1,1,NULL,NULL,NULL,'',1),(1142,24,NULL,6,6,'632','','','','','','','',1,'',0,0,0,1580202184,1580202194,NULL,NULL,0,74.95,35,1,1,NULL,NULL,NULL,'',1),(1143,24,NULL,3,3,'308','','','','','','','',1,'',0,0,0,1580202601,1580202628,NULL,NULL,0,23.35,20,1,1,NULL,NULL,NULL,'',1),(1144,24,NULL,3,3,'310','','','','','','','',1,'',0,0,0,1580202676,1580202696,NULL,NULL,0,49.95,20,1,1,NULL,NULL,NULL,'',1),(1145,24,NULL,3,3,'311','','','','','','','',1,'',0,0,0,1580202775,1580202794,NULL,NULL,0,17.51,20,1,1,NULL,NULL,NULL,'',1),(1146,24,NULL,3,3,'312','','','','','','','',1,'',0,0,0,1580202902,1580202921,NULL,NULL,0,49.95,20,1,1,NULL,NULL,NULL,'',1),(1147,24,NULL,3,3,'313','','','','','','','',1,'',0,0,0,1580202965,1580202984,NULL,NULL,0,17.51,20,1,1,NULL,NULL,NULL,'',1),(1148,24,NULL,3,3,'314','','','','','','','',1,'',0,0,0,1580203091,1580203117,NULL,NULL,0,49.07,20,1,1,NULL,NULL,NULL,'',1),(1149,24,NULL,3,3,'315','','','','','','','',1,'',0,0,0,1580203190,1580203243,NULL,NULL,0,18.17,20,1,1,NULL,NULL,NULL,'',1),(1150,24,NULL,3,3,'317','','','','','','','',1,'',0,0,0,1580203291,1580203311,NULL,NULL,0,18.04,20,1,1,NULL,NULL,NULL,'',1),(1151,24,NULL,3,3,'322','','','','','','','',1,'',0,0,0,1580203348,1580203365,NULL,NULL,0,34.70,20,1,1,NULL,NULL,NULL,'',1),(1152,24,NULL,3,3,'323','','','','','','','',1,'',0,0,0,1580203398,1580203418,NULL,NULL,0,46.75,20,1,1,NULL,NULL,NULL,'',1),(1153,24,NULL,3,3,'325','','','','','','','',1,'',0,0,0,1580203469,1580203490,NULL,NULL,0,80.11,20,1,1,NULL,NULL,NULL,'',1),(1154,24,NULL,3,3,'331','','','','','','','',1,'',0,0,0,1580203547,1580203565,NULL,NULL,0,49.59,20,1,1,NULL,NULL,NULL,'',1),(1155,24,NULL,3,3,'332','','','','','','','',1,'',0,0,0,1580203611,1580203629,NULL,NULL,0,50.04,20,1,1,NULL,NULL,NULL,'',1),(1156,24,NULL,3,3,'334','','','','','','','',1,'',0,0,0,1580203701,1580203716,NULL,NULL,0,18.00,20,1,1,NULL,NULL,NULL,'',1),(1157,24,NULL,3,3,'336','','','','','','','',1,'',0,0,0,1580203767,1580203789,NULL,NULL,0,18.20,20,1,1,NULL,NULL,NULL,'',1),(1158,24,NULL,3,3,'337','','','','','','','',1,'',0,0,0,1580203846,1580203881,NULL,NULL,0,89.27,20,1,1,NULL,NULL,NULL,'',1),(1159,24,NULL,3,3,'338','','','','','','','',1,'',0,0,0,1580204122,1580204136,NULL,NULL,0,17.51,20,1,1,NULL,NULL,NULL,'',1),(1160,24,NULL,3,3,'339','','','','','','','',1,'',0,0,0,1580204189,1580204240,NULL,NULL,0,117.03,20,1,1,NULL,NULL,NULL,'',1),(1161,24,NULL,3,3,'340','','','','','','','',1,'',0,0,0,1580204301,1580204318,NULL,NULL,0,17.51,20,1,1,NULL,NULL,NULL,'',1),(1162,24,NULL,3,3,'346','','','','','','','',1,'',0,0,0,1580204366,1580204390,NULL,NULL,0,71.32,20,1,1,NULL,NULL,NULL,'',1),(1163,24,NULL,6,6,'633','','','','','','','',1,'',0,0,0,1580204417,1580204427,NULL,NULL,0,36.08,35,1,1,NULL,NULL,NULL,'',1),(1164,24,NULL,3,3,'349','','','','','','','',1,'',0,0,0,1580204426,1580204446,NULL,NULL,0,8.20,20,1,1,NULL,NULL,NULL,'',1),(1165,22,15,1,1,'108','','','','','','','',1,'',0,0,0,1580204441,1580204481,NULL,NULL,0,72.60,15,1,1,NULL,NULL,NULL,'',1),(1166,24,NULL,6,6,'634','','','','','','','',1,'',0,0,0,1580204453,1580204464,NULL,NULL,0,50.03,35,1,1,NULL,NULL,NULL,'',1),(1167,24,NULL,6,6,'635','','','','','','','',1,'',0,0,0,1580204504,1580204513,NULL,NULL,0,37.26,35,1,1,NULL,NULL,NULL,'',1),(1168,24,NULL,3,3,'350','','','','','','','',1,'',0,0,0,1580204521,1580204537,NULL,NULL,0,19.33,20,1,1,NULL,NULL,NULL,'',1),(1169,24,NULL,6,6,'636','','','','','','','',1,'',0,0,0,1580204541,1580204550,NULL,NULL,0,49.94,35,1,1,NULL,NULL,NULL,'',1),(1170,24,NULL,7,7,'713','','','','','','','',1,'',0,0,0,1580204577,1580204588,NULL,NULL,0,37.27,35,1,1,NULL,NULL,NULL,'',1),(1171,24,NULL,4,4,'408','','','','','','','',1,'',0,0,0,1580204595,1580204622,NULL,NULL,0,23.35,20,1,1,NULL,NULL,NULL,'',1),(1172,22,15,1,1,'110','','','','','','','',1,'',0,0,0,1580204607,1580204631,NULL,NULL,0,73.60,15,1,1,NULL,NULL,NULL,'',1),(1173,24,NULL,7,7,'717','','','','','','','',1,'',0,0,0,1580204614,1580204623,NULL,NULL,0,37.00,35,1,1,NULL,NULL,NULL,'',1),(1174,24,NULL,7,7,'736','','','','','','','',1,'',0,0,0,1580204652,1580204664,NULL,NULL,0,19.64,35,1,1,NULL,NULL,NULL,'',1),(1175,24,NULL,4,4,'410','','','','','','','',1,'',0,0,0,1580204662,1580204684,NULL,NULL,0,48.95,20,1,1,NULL,NULL,NULL,'',1),(1176,24,NULL,4,4,'411а','','','','','','','',1,'',0,0,0,1580204736,1580204764,NULL,NULL,0,20.37,20,1,1,NULL,NULL,NULL,'',1),(1177,22,15,1,1,'129','','','','','','','',1,'',0,0,0,1580204759,1580204769,NULL,NULL,0,155.50,15,1,1,NULL,NULL,NULL,'',1),(1178,22,15,1,1,'125','','','','','','','',1,'',0,0,0,1580204798,1580204812,NULL,NULL,0,149.10,15,1,1,NULL,NULL,NULL,'',1),(1179,24,NULL,4,4,'411б','','','','','','','',1,'',0,0,0,1580204805,1580204832,NULL,NULL,0,16.30,20,1,1,NULL,NULL,NULL,'',1),(1180,22,15,1,1,'133','','','','','','','',1,'',0,0,0,1580204833,1580204842,NULL,NULL,0,150.30,15,1,1,NULL,NULL,NULL,'',1),(1181,22,15,1,1,'136','','','','','','','',1,'',0,0,0,1580204864,1580204874,NULL,NULL,0,146.70,15,1,1,NULL,NULL,NULL,'',1),(1182,24,NULL,4,4,'412','','','','','','','',1,'',0,0,0,1580204879,1580204903,NULL,NULL,0,49.95,20,1,1,NULL,NULL,NULL,'',1),(1183,24,NULL,4,4,'414','','','','','','','',1,'',0,0,0,1580205000,1580205028,NULL,NULL,0,49.07,20,1,1,NULL,NULL,NULL,'',1),(1184,24,NULL,4,4,'415','','','','','','','',1,'',0,0,0,1580205083,1580205100,NULL,NULL,0,18.17,20,1,1,NULL,NULL,NULL,'',1),(1185,22,15,2,2,'213','','','','','','','',1,'',0,0,0,1580205083,1580205092,NULL,NULL,0,65.70,15,1,1,NULL,NULL,NULL,'',1),(1186,22,15,2,2,'214','','','','','','','',1,'',0,0,0,1580205122,1580205131,NULL,NULL,0,65.70,15,1,1,NULL,NULL,NULL,'',1),(1187,24,NULL,4,4,'422','','','','','','','',1,'',0,0,0,1580205143,1580205169,NULL,NULL,0,34.70,20,1,1,NULL,NULL,NULL,'',1),(1188,22,15,2,2,'216','','','','','','','',1,'',0,0,0,1580205153,1580205161,NULL,NULL,0,204.50,15,1,1,NULL,NULL,NULL,'',1),(1189,22,15,2,2,'225','','','','','','','',1,'',0,0,0,1580205192,1580205201,NULL,NULL,0,91.00,15,1,1,NULL,NULL,NULL,'',1),(1190,24,NULL,4,4,'423','','','','','','','',1,'',0,0,0,1580205222,1580205244,NULL,NULL,0,46.75,20,1,1,NULL,NULL,NULL,'',1),(1191,22,15,2,2,'233','','','','','','','',1,'',0,0,0,1580205224,1580205234,NULL,NULL,0,74.40,15,1,1,NULL,NULL,NULL,'',1),(1192,24,NULL,5,5,'513','','','','','','','',1,'',0,0,0,1580205226,1580205237,NULL,NULL,0,37.20,27,1,1,NULL,NULL,NULL,'',1),(1193,22,15,2,2,'236','','','','','','','',1,'',0,0,0,1580205256,1580205264,NULL,NULL,0,74.40,15,1,1,NULL,NULL,NULL,'',1),(1194,22,15,3,3,'313','','','','','','','',1,'',0,0,0,1580205284,1580205292,NULL,NULL,0,66.00,15,1,1,NULL,NULL,NULL,'',1),(1195,24,NULL,4,4,'425','','','','','','','',1,'',0,0,0,1580205292,1580205319,NULL,NULL,0,84.04,20,1,1,NULL,NULL,NULL,'',1),(1196,22,15,3,3,'314','','','','','','','',1,'',0,0,0,1580205314,1580205323,NULL,NULL,0,66.00,15,1,1,NULL,NULL,NULL,'',1),(1197,22,15,3,3,'324','','','','','','','',1,'',0,0,0,1580205345,1580205355,NULL,NULL,0,42.30,15,1,1,NULL,NULL,NULL,'',1),(1198,24,NULL,4,4,'434','','','','','','','',1,'',0,0,0,1580205365,1580205392,NULL,NULL,0,18.00,20,1,1,NULL,NULL,NULL,'',1),(1199,22,15,3,3,'332','','','','','','','',1,'',0,0,0,1580205376,1580205386,NULL,NULL,0,102.30,15,1,1,NULL,NULL,NULL,'',1),(1200,22,15,3,3,'335','','','','','','','',1,'',0,0,0,1580205408,1580205419,NULL,NULL,0,100.70,15,1,1,NULL,NULL,NULL,'',1),(1201,22,15,4,4,'412','','','','','','','',1,'',0,0,0,1580205440,1580205451,NULL,NULL,0,204.50,15,1,1,NULL,NULL,NULL,'',1),(1202,24,NULL,4,4,'436','','','','','','','',1,'',0,0,0,1580205451,1580205470,NULL,NULL,0,18.20,20,1,1,NULL,NULL,NULL,'',1),(1203,22,NULL,4,4,'415','','','','','','','',1,'',0,0,0,1580205473,1580205481,NULL,NULL,0,65.60,15,1,1,NULL,NULL,NULL,'',1),(1204,24,NULL,4,4,'437','','','','','','','',1,'',0,0,0,1580205513,1580205530,NULL,NULL,0,89.18,20,1,1,NULL,NULL,NULL,'',1),(1205,24,NULL,4,4,'439','','','','','','','',1,'',0,0,0,1580205587,1580205611,NULL,NULL,0,117.04,20,1,1,NULL,NULL,NULL,'',1),(1206,22,15,4,4,'416Б','','','','','','','',1,'',0,0,0,1580205619,1580205630,NULL,NULL,0,65.60,15,1,1,NULL,NULL,NULL,'',1),(1207,24,NULL,4,4,'447','','','','','','','',1,'',0,0,0,1580205706,1580205732,NULL,NULL,0,8.20,20,1,1,NULL,NULL,NULL,'',1),(1208,22,15,4,4,'418Б','','','','','','','',1,'',0,0,0,1580205760,1580205770,NULL,NULL,0,211.60,15,1,1,NULL,NULL,NULL,'',1),(1209,24,NULL,4,4,'448','','','','','','','',1,'',0,0,0,1580205785,1580205806,NULL,NULL,0,8.20,20,1,1,NULL,NULL,NULL,'',1),(1210,22,15,4,4,'434','','','','','','','',1,'',0,0,0,1580205792,1580205801,NULL,NULL,0,74.40,15,1,1,NULL,NULL,NULL,'',1),(1211,22,15,4,4,'438','','','','','','','',1,'',0,0,0,1580205824,1580205835,NULL,NULL,0,74.40,15,1,1,NULL,NULL,NULL,'',1),(1212,22,15,5,5,'513Б','','','','','','','',1,'',0,0,0,1580205871,1580205881,NULL,NULL,0,65.60,15,1,1,NULL,NULL,NULL,'',1),(1213,22,15,5,5,'514Б','','','','','','','',1,'',0,0,0,1580205908,1580205918,NULL,NULL,0,65.60,15,1,1,NULL,NULL,NULL,'',1),(1214,22,15,5,5,'533','','','','','','','',1,'',0,0,0,1580205941,1580205954,NULL,NULL,0,74.40,15,1,1,NULL,NULL,NULL,'',1),(1215,22,15,5,5,'535','','','','','','','',1,'',0,0,0,1580205978,1580205988,NULL,NULL,0,74.40,15,1,1,NULL,NULL,NULL,'',1),(1216,24,NULL,5,5,'514','','','','','','','',1,'',0,0,0,1580206204,1580206216,NULL,NULL,0,49.90,27,1,1,NULL,NULL,NULL,'',1),(1217,24,NULL,5,5,'515','','','','','','','',1,'',0,0,0,1580206243,1580206252,NULL,NULL,0,36.00,27,1,1,NULL,NULL,NULL,'',1),(1218,24,NULL,5,5,'516','','','','','','','',1,'',0,0,0,1580206277,1580206288,NULL,NULL,0,49.90,27,1,1,NULL,NULL,NULL,'',1),(1219,24,NULL,5,5,'517','','','','','','','',1,'',0,0,0,1580206373,1580206383,NULL,NULL,0,37.20,27,1,1,NULL,NULL,NULL,'',1),(1220,24,NULL,5,5,'518','','','','','','','',1,'',0,0,0,1580206405,1580206413,NULL,NULL,0,49.80,27,1,1,NULL,NULL,NULL,'',1),(1221,24,NULL,5,5,'524','','','','','','','',1,'',0,0,0,1580206449,1580206458,NULL,NULL,0,51.10,27,1,1,NULL,NULL,NULL,'',1),(1222,7,18,1,2,'П5','','','','','','','',1,'',0,0,0,1580206534,1580206545,NULL,NULL,0,202.50,2,1,1,NULL,NULL,NULL,'',1),(1223,7,18,1,2,'П6','','','','','','','',1,'',0,0,0,1580206567,1580206578,NULL,NULL,0,202.50,2,1,1,NULL,NULL,NULL,'',1),(1224,7,18,2,2,'П8','','','','','','','',1,'',0,0,0,1580206604,1580206614,NULL,NULL,0,108.30,2,1,1,NULL,NULL,NULL,'',1),(1225,24,NULL,5,5,'540','','','','','','','',1,'',0,0,0,1580206632,1580206645,NULL,NULL,0,50.30,27,1,1,NULL,NULL,NULL,'',1),(1226,7,NULL,2,2,'П8а','','','','','','','',1,'',0,0,0,1580206643,1580206653,NULL,NULL,0,150.40,2,1,1,NULL,NULL,NULL,'',1),(1227,24,NULL,5,5,'544','','','','','','','',1,'',0,0,0,1580206674,1580206684,NULL,NULL,0,89.10,27,1,1,NULL,NULL,NULL,'',1),(1228,7,18,1,2,'П13','','','','','','','',1,'',0,0,0,1580206677,1580206686,NULL,NULL,0,279.20,2,1,1,NULL,NULL,NULL,'',1),(1229,24,NULL,5,5,'546','','','','','','','',1,'',0,0,0,1580206714,1580206722,NULL,NULL,0,117.00,27,1,1,NULL,NULL,NULL,'',1),(1230,7,18,1,2,'П14','','','','','','','',1,'',0,0,0,1580206714,1580206724,NULL,NULL,0,223.70,2,1,1,NULL,NULL,NULL,'',1),(1231,7,18,2,2,'248','','','','','','','',1,'',0,0,0,1580206743,1580206752,NULL,NULL,0,34.00,2,1,1,NULL,NULL,NULL,'',1),(1232,7,18,2,2,'248а','','','','','','','',1,'',0,0,0,1580206774,1580206785,NULL,NULL,0,51.00,2,1,1,NULL,NULL,NULL,'',1),(1233,24,NULL,5,5,'557','','','','','','','',1,'',0,0,0,1580206776,1580206785,NULL,NULL,0,19.30,27,1,1,NULL,NULL,NULL,'',1),(1234,7,NULL,5,5,'503','','','','','','','',1,'',0,0,0,1580206806,1580206814,NULL,NULL,0,43.70,2,1,1,NULL,NULL,NULL,'',1),(1235,24,NULL,5,5,'558','','','','','','','',1,'',0,0,0,1580206808,1580206818,NULL,NULL,0,19.30,27,1,1,NULL,NULL,NULL,'',1),(1236,7,18,5,5,'504','','','','','','','',1,'',0,0,0,1580206835,1580206853,NULL,NULL,0,43.70,2,1,1,NULL,NULL,NULL,'',1),(1237,7,18,5,5,'505','','','','','','','',1,'',0,0,0,1580206879,1580206888,NULL,NULL,0,43.80,2,1,1,NULL,NULL,NULL,'',1),(1238,7,18,5,5,'506','','','','','','','',1,'',0,0,0,1580206911,1580206921,NULL,NULL,0,43.80,2,1,1,NULL,NULL,NULL,'',1),(1239,7,18,5,5,'507','','','','','','','',1,'',0,0,0,1580206946,1580206956,NULL,NULL,0,43.70,2,1,1,NULL,NULL,NULL,'',1),(1240,7,18,5,5,'508','','','','','','','',1,'',0,0,0,1580207027,1580207038,NULL,NULL,0,43.70,2,1,1,NULL,NULL,NULL,'',1),(1241,7,18,5,5,'510','','','','','','','',1,'',0,0,0,1580207062,1580207071,NULL,NULL,0,51.75,2,1,1,NULL,NULL,NULL,'',1),(1242,7,18,5,5,'515','','','','','','','',1,'',0,0,0,1580207095,1580207104,NULL,NULL,0,46.03,2,1,1,NULL,NULL,NULL,'',1),(1243,7,18,5,5,'523','','','','','','','',1,'',0,0,0,1580207129,1580207138,NULL,NULL,0,52.96,2,1,1,NULL,NULL,NULL,'',1),(1244,7,18,5,5,'524','','','','','','','',1,'',0,0,0,1580207159,1580207169,NULL,NULL,0,52.96,2,1,1,NULL,NULL,NULL,'',1),(1245,7,18,5,5,'526б','','','','','','','',1,'',0,0,0,1580207195,1580207205,NULL,NULL,0,77.34,2,1,1,NULL,NULL,NULL,'',1),(1246,7,NULL,5,5,'533','','','','','','','',1,'',0,0,0,1580207227,1580207236,NULL,NULL,0,52.73,2,1,1,NULL,NULL,NULL,'',1),(1247,7,18,5,5,'549','','','','','','','',1,'',0,0,0,1580207263,1580207272,NULL,NULL,0,43.70,2,1,1,NULL,NULL,NULL,'',1),(1248,7,18,5,5,'570','','','','','','','',1,'',0,0,0,1580207298,1580207307,NULL,NULL,0,17.08,2,1,1,NULL,NULL,NULL,'',1),(1249,7,18,5,5,'571','','','','','','','',1,'',0,0,0,1580207334,1580207348,NULL,NULL,0,17.08,2,1,1,NULL,NULL,NULL,'',1),(1250,7,18,5,5,'572','','','','','','','',1,'',0,0,0,1580207370,1580207379,NULL,NULL,0,16.84,2,1,1,NULL,NULL,NULL,'',1),(1251,7,18,5,5,'574','','','','','','','',1,'',0,0,0,1580207403,1580207412,NULL,NULL,0,52.73,2,1,1,NULL,NULL,NULL,'',1),(1252,7,18,5,5,'577','','','','','','','',1,'',0,0,0,1580207436,1580207446,NULL,NULL,0,35.87,2,1,1,NULL,NULL,NULL,'',1),(1253,7,18,5,5,'579','','','','','','','',1,'',0,0,0,1580207470,1580207479,NULL,NULL,0,52.95,2,1,1,NULL,NULL,NULL,'',1),(1254,7,18,5,5,'580','','','','','','','',1,'',0,0,0,1580207499,1580207507,NULL,NULL,0,16.84,2,1,1,NULL,NULL,NULL,'',1),(1255,7,18,5,5,'582','','','','','','','',1,'',0,0,0,1580207535,1580207544,NULL,NULL,0,53.73,2,1,1,NULL,NULL,NULL,'',1),(1256,7,18,5,5,'582а','','','','','','','',1,'',0,0,0,1580207568,1580207577,NULL,NULL,0,41.92,2,1,1,NULL,NULL,NULL,'',1),(1257,7,18,6,6,'64','','','','','','','',1,'',0,0,0,1580207609,1580207618,NULL,NULL,0,33.80,2,1,1,NULL,NULL,NULL,'',1),(1258,7,18,6,6,'604','','','','','','','',1,'',0,0,0,1580207946,1580207955,NULL,NULL,0,43.80,2,1,1,NULL,NULL,NULL,'',1),(1259,7,18,6,6,'605','','','','','','','',1,'',0,0,0,1580207978,1580207987,NULL,NULL,0,42.90,2,1,1,NULL,NULL,NULL,'',1),(1260,7,18,6,6,'606','','','','','','','',1,'',0,0,0,1580208010,1580208020,NULL,NULL,0,43.10,2,1,1,NULL,NULL,NULL,'',1),(1261,7,NULL,6,6,'607','','','','','','','',1,'',0,0,0,1580208043,1580208056,NULL,NULL,0,43.30,2,1,1,NULL,NULL,NULL,'',1),(1262,7,18,6,6,'609','','','','','','','',1,'',0,0,0,1580208079,1580208088,NULL,NULL,0,51.20,2,1,1,NULL,NULL,NULL,'',1),(1263,7,NULL,6,6,'612','','','','','','','',1,'',0,0,0,1580208109,1580208118,NULL,NULL,0,53.10,2,1,1,NULL,NULL,NULL,'',1),(1264,7,18,6,6,'613','','','','','','','',1,'',0,0,0,1580208141,1580208150,NULL,NULL,0,46.80,2,1,1,NULL,NULL,NULL,'',1),(1265,7,18,6,6,'614','','','','','','','',1,'',0,0,0,1580208178,1580208258,NULL,NULL,0,50.90,2,1,1,NULL,NULL,NULL,'',1),(1266,7,18,6,6,'615','','','','','','','',1,'',0,0,0,1580208282,1580208291,NULL,NULL,0,34.50,2,1,1,NULL,NULL,NULL,'',1),(1267,7,18,6,6,'624','','','','','','','',1,'',0,0,0,1580208320,1580208329,NULL,NULL,0,31.70,2,1,1,NULL,NULL,NULL,'',1),(1268,7,18,6,6,'637','','','','','','','',1,'',0,0,0,1580208353,1580208363,NULL,NULL,0,33.50,2,1,1,NULL,NULL,NULL,'',1),(1269,7,18,6,6,'642','','','','','','','',1,'',0,0,0,1580208384,1580208395,NULL,NULL,0,28.40,2,1,1,NULL,NULL,NULL,'',1),(1270,7,18,6,6,'645','','','','','','','',1,'',0,0,0,1580208418,1580208427,NULL,NULL,0,34.80,2,1,1,NULL,NULL,NULL,'',1),(1271,7,18,6,6,'653','','','','','','','',1,'',0,0,0,1580208449,1580208457,NULL,NULL,0,42.60,2,1,1,NULL,NULL,NULL,'',1),(1272,7,18,6,6,'659','','','','','','','',1,'',0,0,0,1580208511,1580208529,NULL,NULL,0,43.30,2,1,1,NULL,NULL,NULL,'',1),(1273,7,18,6,6,'660','','','','','','','',1,'',0,0,0,1580208562,1580208571,NULL,NULL,0,33.10,2,1,1,NULL,NULL,NULL,'',1),(1274,7,18,6,6,'671','','','','','','','',1,'',0,0,0,1580208594,1580208602,NULL,NULL,0,33.30,2,1,1,NULL,NULL,NULL,'',1),(1275,7,18,6,6,'678','','','','','','','',1,'',0,0,0,1580208625,1580208634,NULL,NULL,0,34.40,2,1,1,NULL,NULL,NULL,'',1),(1276,7,18,6,6,'682','','','','','','','',1,'',0,0,0,1580208670,1580208685,NULL,NULL,0,32.80,2,1,1,NULL,NULL,NULL,'',1),(1277,7,NULL,6,6,'687','','','','','','','',1,'',0,0,0,1580208708,1580208722,NULL,NULL,0,34.80,2,1,1,NULL,NULL,NULL,'',1),(1278,7,NULL,6,6,'685','','','','','','','',1,'',0,0,0,1580208764,1580208774,NULL,NULL,0,69.80,2,1,1,NULL,NULL,NULL,'',1),(1279,7,18,6,6,'696','','','','','','','',1,'',0,0,0,1580208799,1580208810,NULL,NULL,0,34.60,2,1,1,NULL,NULL,NULL,'',1),(1280,7,18,7,7,'71','','','','','','','',1,'',0,0,0,1580208833,1580208871,NULL,NULL,0,34.20,2,1,1,NULL,NULL,NULL,'',1),(1281,7,18,7,7,'72','','','','','','','',1,'',0,0,0,1580208894,1580208907,NULL,NULL,0,34.70,2,1,1,NULL,NULL,NULL,'',1),(1282,7,NULL,7,7,'73','','','','','','','',1,'',0,0,0,1580208931,1580208939,NULL,NULL,0,34.70,2,1,1,NULL,NULL,NULL,'',1),(1283,7,18,7,7,'706','','','','','','','',1,'',0,0,0,1580208963,1580208974,NULL,NULL,0,43.20,2,1,1,NULL,NULL,NULL,'',1),(1284,7,18,7,7,'707','','','','','','','',1,'',0,0,0,1580208995,1580209005,NULL,NULL,0,43.50,2,1,1,NULL,NULL,NULL,'',1),(1285,7,18,7,7,'713','','','','','','','',1,'',0,0,0,1580209027,1580209035,NULL,NULL,0,35.10,2,1,1,NULL,NULL,NULL,'',1),(1286,7,18,7,7,'731','','','','','','','',1,'',0,0,0,1580209055,1580209065,NULL,NULL,0,31.00,2,1,1,NULL,NULL,NULL,'',1),(1287,7,18,7,7,'735','','','','','','','',1,'',0,0,0,1580209086,1580209099,NULL,NULL,0,30.00,2,1,1,NULL,NULL,NULL,'',1),(1288,7,18,7,7,'736','','','','','','','',1,'',0,0,0,1580209161,1580209172,NULL,NULL,0,33.10,2,1,1,NULL,NULL,NULL,'',1),(1289,7,18,7,7,'740','','','','','','','',1,'',0,0,0,1580209191,1580209201,NULL,NULL,0,34.40,2,1,1,NULL,NULL,NULL,'',1),(1290,7,18,7,7,'779','','','','','','','',1,'',0,0,0,1580209222,1580209232,NULL,NULL,0,34.10,2,1,1,NULL,NULL,NULL,'',1),(1291,7,18,7,7,'780','','','','','','','',1,'',0,0,0,1580209252,1580209260,NULL,NULL,0,34.30,2,1,1,NULL,NULL,NULL,'',1),(1292,7,NULL,7,7,'783','','','','','','','',1,'',0,0,0,1580209283,1580209293,NULL,NULL,0,33.30,2,1,1,NULL,NULL,NULL,'',1),(1293,7,18,7,7,'782','','','','','','','',1,'',0,0,0,1580209332,1580209340,NULL,NULL,0,34.80,2,1,1,NULL,NULL,NULL,'',1),(1294,22,14,3,3,'3018А','','','','','','','',1,'',0,0,0,1580209371,1580209929,NULL,NULL,1,71.50,25,1,1,NULL,NULL,NULL,'',1),(1295,7,NULL,7,7,'785','','','','','','','',1,'',0,0,0,1580209376,1580209387,NULL,NULL,0,34.40,2,1,1,NULL,NULL,NULL,'',1),(1296,7,18,7,7,'787','','','','','','','',1,'',0,0,0,1580209416,1580209425,NULL,NULL,0,34.10,2,1,1,NULL,NULL,NULL,'',1),(1297,7,18,7,7,'790','','','','','','','',1,'',0,0,0,1580209447,1580209457,NULL,NULL,0,34.10,2,1,1,NULL,NULL,NULL,'',1),(1298,7,18,1,1,'МЗ-0','','','','','','','',1,'',0,0,0,1580209482,1580209491,NULL,NULL,0,50.00,2,1,1,NULL,NULL,NULL,'',1),(1299,7,18,1,1,'МЗ-1','','','','','','','',1,'',0,0,0,1580209512,1580209521,NULL,NULL,0,60.00,2,1,1,NULL,NULL,NULL,'',1),(1300,7,NULL,1,1,'МЗ-2','','','','','','','',1,'',0,0,0,1580209544,1580209555,NULL,NULL,0,60.00,2,1,1,NULL,NULL,NULL,'',1),(1301,7,18,1,1,'МЗ-3','','','','','','','',1,'',0,0,0,1580209574,1580209583,NULL,NULL,0,60.00,2,1,1,NULL,NULL,NULL,'',1),(1302,7,18,1,1,'МЗ-4','','','','','','','',1,'',0,0,0,1580209609,1580209617,NULL,NULL,0,60.00,2,1,1,NULL,NULL,NULL,'',1),(1303,22,14,3,3,'3019А','','','','','','','',1,'',0,0,0,1580209826,1580209916,NULL,NULL,1,71.50,25,1,1,NULL,NULL,NULL,'',1),(1304,22,14,3,3,'3020А','','','','','','','',1,'',0,0,0,1580209978,1580209988,NULL,NULL,0,73.40,25,1,1,NULL,NULL,NULL,'',1),(1305,22,14,3,3,'3021А','','','','','','','',1,'',0,0,0,1580210031,1580210042,NULL,NULL,0,67.00,25,1,1,NULL,NULL,NULL,'',1),(1306,22,14,3,3,'3022А','','','','','','','',1,'',0,0,0,1580210074,1580210088,NULL,NULL,0,45.50,25,1,1,NULL,NULL,NULL,'',1),(1307,22,14,3,3,'3023А','','','','','','','',1,'',0,0,0,1580210200,1580210215,NULL,NULL,0,42.70,25,1,1,NULL,NULL,NULL,'',1),(1308,22,14,3,3,'3024А','','','','','','','',1,'',0,0,0,1580210243,1580210252,NULL,NULL,0,45.90,25,1,1,NULL,NULL,NULL,'',1),(1309,22,14,3,3,'3026А','','','','','','','',1,'',0,0,0,1580210280,1580210290,NULL,NULL,0,42.00,25,1,1,NULL,NULL,NULL,'',1),(1310,22,NULL,2,3,'210','','','','','','','',1,'',0,0,0,1580210310,1580210333,NULL,NULL,0,211.60,15,1,1,NULL,NULL,NULL,'',1),(1311,22,14,3,3,'3027А','','','','','','','',1,'',0,0,0,1580210332,1580210342,NULL,NULL,0,44.80,25,1,1,NULL,NULL,NULL,'',1),(1312,22,14,3,3,'3028А','','','','','','','',1,'',0,0,0,1580210370,1580210384,NULL,NULL,0,46.20,25,1,1,NULL,NULL,NULL,'',1),(1313,22,14,3,3,'3030А','','','','','','','',1,'',0,0,0,1580210415,1580210426,NULL,NULL,0,20.70,25,1,1,NULL,NULL,NULL,'',1),(1314,22,14,3,3,'3031А','','','','','','','',1,'',0,0,0,1580210453,1580210469,NULL,NULL,0,42.70,25,1,1,NULL,NULL,NULL,'',1),(1315,22,14,3,3,'3032А','','','','','','','',1,'',0,0,0,1580210510,1580210519,NULL,NULL,0,42.10,25,1,1,NULL,NULL,NULL,'',1),(1316,22,14,3,3,'3065А','','','','','','','',1,'',0,0,0,1580210553,1580210560,NULL,NULL,0,98.00,25,1,1,NULL,NULL,NULL,'',1),(1317,22,14,3,3,'3067А','','','','','','','',1,'',0,0,0,1580210614,1580210628,NULL,NULL,0,99.10,25,1,1,NULL,NULL,NULL,'',1),(1318,22,14,3,3,'3069А','','','','','','','',1,'',0,0,0,1580210659,1580210673,NULL,NULL,0,80.70,25,1,1,NULL,NULL,NULL,'',1),(1319,22,14,2,2,'225А','','','','','','','',1,'',0,0,0,1580210707,1580210717,NULL,NULL,0,45.00,25,1,1,NULL,NULL,NULL,'',1),(1320,22,15,1,1,'136Б','','','','','','','',1,'',0,0,0,1580210745,1580210756,NULL,NULL,0,146.70,25,1,1,NULL,NULL,NULL,'',1),(1321,22,14,1,1,'129Б','','','','','','','',1,'',0,0,0,1580210787,1580210797,NULL,NULL,0,155.50,25,1,1,NULL,NULL,NULL,'',1),(1322,7,18,8,8,'802','','','','','','','',1,'',0,0,0,1580210894,1580210901,NULL,NULL,0,43.00,39,1,1,NULL,NULL,NULL,'',1),(1323,7,18,8,8,'803','','','','','','','',1,'',0,0,0,1580210966,1580210976,NULL,NULL,0,43.00,39,1,1,NULL,NULL,NULL,'',1),(1324,7,18,8,8,'804','','','','','','','',1,'',0,0,0,1580211019,1580211030,NULL,NULL,0,43.00,39,1,1,NULL,NULL,NULL,'',1),(1325,7,18,8,8,'807','','','','','','','',1,'',0,0,0,1580211063,1580211074,NULL,NULL,0,43.00,39,1,1,NULL,NULL,NULL,'',1),(1326,7,18,8,8,'809','','','','','','','',1,'',0,0,0,1580211574,1580211779,NULL,NULL,1,43.00,39,1,1,NULL,NULL,NULL,'',1),(1327,7,18,8,8,'810','','','','','','','',1,'',0,0,0,1580211622,1580211634,NULL,NULL,0,34.00,39,1,1,NULL,NULL,NULL,'',1),(1328,7,18,8,8,'813','','','','','','','',1,'',0,0,0,1580211660,1580211673,NULL,NULL,0,34.00,39,1,1,NULL,NULL,NULL,'',1),(1329,7,18,8,8,'814','','','','','','','',1,'',0,0,0,1580211714,1580211724,NULL,NULL,0,34.00,39,1,1,NULL,NULL,NULL,'',1),(1330,7,18,8,8,'851','','','','','','','',1,'',0,0,0,1580211806,1580211813,NULL,NULL,0,43.00,39,1,1,NULL,NULL,NULL,'',1),(1331,7,18,8,8,'852','','','','','','','',1,'',0,0,0,1580211840,1580211848,NULL,NULL,0,43.00,39,1,1,NULL,NULL,NULL,'',1),(1332,7,18,8,8,'853','','','','','','','',1,'',0,0,0,1580211874,1580211881,NULL,NULL,0,43.00,39,1,1,NULL,NULL,NULL,'',1),(1333,7,18,2,2,'261','','','','','','','',1,'',0,0,0,1580211962,1580211974,NULL,NULL,0,70.20,53,1,1,NULL,NULL,NULL,'',1),(1334,7,18,3,3,'308','','','','','','','',1,'',0,0,0,1580212002,1580212087,NULL,NULL,1,33.60,53,1,1,NULL,NULL,NULL,'',1),(1335,7,18,3,3,'309','','','','','','','',1,'',0,0,0,1580212127,1580212135,NULL,NULL,0,52.30,53,1,1,NULL,NULL,NULL,'',1),(1336,7,18,3,3,'313','','','','','','','',1,'',0,0,0,1580212185,1580212195,NULL,NULL,0,16.90,53,1,1,NULL,NULL,NULL,'',1),(1337,7,18,3,3,'318','','','','','','','',1,'',0,0,0,1580212237,1580212248,NULL,NULL,0,34.00,53,1,1,NULL,NULL,NULL,'',1),(1338,7,18,3,3,'320','','','','','','','',1,'',0,0,0,1580212275,1580212285,NULL,NULL,0,52.20,53,1,1,NULL,NULL,NULL,'',1),(1339,7,18,3,3,'356','','','','','','','',1,'',0,0,0,1580212316,1580212325,NULL,NULL,0,34.50,53,1,1,NULL,NULL,NULL,'',1),(1340,7,18,3,3,'357','','','','','','','',1,'',0,0,0,1580212352,1580212363,NULL,NULL,0,34.60,53,1,1,NULL,NULL,NULL,'',1),(1341,7,18,3,3,'358','','','','','','','',1,'',0,0,0,1580212390,1580212403,NULL,NULL,0,34.80,53,1,1,NULL,NULL,NULL,'',1),(1342,7,18,8,8,'836','','','','','','','',1,'',0,0,0,1580212427,1580212448,NULL,NULL,1,33.30,53,1,1,NULL,NULL,NULL,'',1),(1343,7,18,8,8,'842','','','','','','','',1,'',0,0,0,1580212472,1580212483,NULL,NULL,0,34.60,53,1,1,NULL,NULL,NULL,'',1),(1344,8,NULL,2,2,'1','','','','','','','',1,'',0,0,0,1580374466,1580374898,NULL,NULL,0,75.00,30,1,1,NULL,NULL,NULL,'',1),(1345,8,NULL,2,2,'2','','','','','','','',1,'',0,0,0,1580374511,1580374523,NULL,NULL,0,38.00,30,1,1,NULL,NULL,NULL,'',1),(1346,8,NULL,2,2,'5','','','','','','','',1,'',0,0,0,1580374563,1580374578,NULL,NULL,0,28.00,30,1,1,NULL,NULL,NULL,'',1),(1347,8,NULL,2,2,'6','','','','','','','',1,'',0,0,0,1580374669,1580374679,NULL,NULL,0,17.00,30,1,1,NULL,NULL,NULL,'',1),(1348,8,NULL,2,2,'7','','','','','','','',1,'',0,0,0,1580374842,1580374879,NULL,NULL,0,50.00,30,1,1,NULL,NULL,NULL,'',1),(1349,8,NULL,2,2,'8','','','','','','','',1,'',0,0,0,1580374934,1580374945,NULL,NULL,0,18.00,30,1,1,NULL,NULL,NULL,'',1),(1350,8,NULL,1,1,'9','','','','','','','',1,'',0,0,0,1580374974,1580374991,NULL,NULL,0,67.00,30,1,1,NULL,NULL,NULL,'',1),(1351,8,NULL,-1,-1,'','Большая театральная','','','','','','',1,'',0,0,0,1580375063,1580375079,NULL,NULL,0,64.00,30,1,1,NULL,NULL,NULL,'',1),(1352,8,NULL,-1,-1,'','Художественная мастерская','','','','','','',1,'',0,0,0,1580375710,1580375721,NULL,NULL,0,0.00,30,1,1,NULL,NULL,NULL,'',1),(1353,8,NULL,1,1,'','Балетный класс','','','','','','',1,'',0,0,0,1580375768,1580375778,NULL,NULL,0,36.00,30,1,1,NULL,NULL,NULL,'',1),(1354,8,NULL,1,1,'','Актовый зал','','','','','','',1,'',0,0,0,1580375810,1580375824,NULL,NULL,0,72.00,30,1,1,NULL,NULL,NULL,'',1),(1355,7,19,2,2,'201вшб','','','','','','','',1,'',0,0,0,1580379555,1580387960,NULL,NULL,1,41.60,32,1,1,NULL,NULL,NULL,'',1),(1356,7,19,2,2,'202вшб','','','','','','','',1,'',0,0,0,1580379598,1580387967,NULL,NULL,1,42.10,32,1,1,NULL,NULL,NULL,'',1),(1357,7,19,2,2,'203вшб','','','','','','','',1,'',0,0,0,1580379679,1580387976,NULL,NULL,1,44.00,32,1,1,NULL,NULL,NULL,'',1),(1358,7,19,2,2,'204вшб','','','','','','','',1,'',0,0,0,1580379718,1580387983,NULL,NULL,1,85.20,32,1,1,NULL,NULL,NULL,'',1),(1359,7,NULL,2,2,'205вшб','','','','','','','',1,'',0,0,0,1580379760,1580387990,NULL,NULL,1,42.30,32,1,1,NULL,NULL,NULL,'',1),(1360,7,19,3,3,'310вшб','','','','','','','',1,'',0,0,0,1580379849,1580387996,NULL,NULL,1,44.30,32,1,1,NULL,NULL,NULL,'',1),(1361,7,19,3,3,'311вшб','','','','','','','',1,'',0,0,0,1580379913,1580388002,NULL,NULL,1,43.70,32,1,1,NULL,NULL,NULL,'',1),(1362,7,19,3,3,'312вшб','','','','','','','',1,'',0,0,0,1580379955,1580388008,NULL,NULL,1,21.60,32,1,1,NULL,NULL,NULL,'',1),(1363,7,19,3,3,'313вшб','','','','','','','',1,'',0,0,0,1580387927,1580387943,NULL,NULL,0,92.30,32,1,1,NULL,NULL,NULL,'',1),(1364,7,19,3,3,'309вшб','','','','','','','',1,'',0,0,0,1580388031,1580388041,NULL,NULL,0,44.30,32,1,1,NULL,NULL,NULL,'',1),(1365,25,NULL,2,2,'205','','','','','','','',1,'',0,0,0,1580388111,1580388122,NULL,NULL,0,43.18,32,1,1,NULL,NULL,NULL,'',1),(1366,25,NULL,2,2,'206','','','','','','','',1,'',0,0,0,1580388148,1580388372,NULL,NULL,0,43.30,32,1,1,NULL,NULL,NULL,'',1),(1367,25,NULL,2,2,'207','','','','','','','',1,'',0,0,0,1580388401,1580388416,NULL,NULL,0,68.90,32,1,1,NULL,NULL,NULL,'',1),(1368,25,NULL,2,2,'212','','','','','','','',1,'',0,0,0,1580388458,1580388467,NULL,NULL,0,42.10,32,1,1,NULL,NULL,NULL,'',1);
/*!40000 ALTER TABLE `room` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `room_capacity_type_pivot`
--

DROP TABLE IF EXISTS `room_capacity_type_pivot`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `room_capacity_type_pivot` (
  `room_capacity_type_pivot_id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `capacity_type_id` int(11) NOT NULL,
  `room_id` int(10) unsigned NOT NULL,
  `seats_number` int(11) DEFAULT NULL,
  `is_deleted` tinyint(1) NOT NULL DEFAULT 0,
  `is_primary` tinyint(1) NOT NULL DEFAULT 0,
  PRIMARY KEY (`room_capacity_type_pivot_id`),
  KEY `room_capacity_type_pivot_fk_1_idx` (`capacity_type_id`),
  KEY `room_capacity_type_pivot_fk_2_idx` (`room_id`),
  CONSTRAINT `room_capacity_type_pivot_fk_1` FOREIGN KEY (`capacity_type_id`) REFERENCES `capacity_type` (`capacity_type_id`),
  CONSTRAINT `room_capacity_type_pivot_fk_2` FOREIGN KEY (`room_id`) REFERENCES `room` (`room_id`)
) ENGINE=InnoDB AUTO_INCREMENT=1369 DEFAULT CHARSET=utf8 COLLATE=utf8_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `room_capacity_type_pivot`
--

LOCK TABLES `room_capacity_type_pivot` WRITE;
/*!40000 ALTER TABLE `room_capacity_type_pivot` DISABLE KEYS */;
INSERT INTO `room_capacity_type_pivot` VALUES (1,1,1,38,0,1),(2,2,2,34,0,1),(3,2,3,32,0,1),(4,1,4,60,0,1),(5,1,5,56,0,1),(6,1,6,52,0,1),(7,2,7,18,0,1),(8,4,8,50,0,1),(9,1,10,40,0,1),(10,2,9,16,0,1),(11,2,11,24,0,1),(12,1,12,125,0,1),(13,2,13,16,0,1),(14,2,14,24,0,1),(15,3,15,25,0,1),(16,2,16,16,0,1),(17,2,17,10,0,1),(18,1,18,60,0,1),(19,4,19,11,0,1),(20,2,20,18,0,1),(21,1,21,40,0,1),(22,1,22,38,0,1),(23,1,23,150,0,1),(24,4,24,25,0,1),(25,2,25,22,0,1),(26,1,26,227,0,1),(27,1,27,80,0,1),(28,1,28,250,0,1),(29,1,30,148,0,1),(30,2,29,24,0,1),(31,2,31,10,0,1),(32,4,32,25,0,1),(33,1,33,44,0,1),(34,1,34,40,0,1),(35,1,35,150,0,1),(36,1,36,40,0,1),(37,1,38,50,0,1),(38,2,39,24,0,1),(39,4,40,30,0,1),(40,1,41,64,0,1),(41,2,42,22,0,1),(42,4,43,25,0,1),(43,1,45,46,0,1),(44,1,46,66,0,1),(45,2,47,24,0,1),(46,1,44,30,0,1),(47,2,49,10,0,1),(48,1,50,40,0,1),(49,4,51,25,0,1),(50,1,52,46,0,1),(51,2,55,20,0,1),(52,1,56,36,0,1),(53,2,57,12,0,1),(54,4,58,25,0,1),(55,2,59,24,0,1),(56,1,60,54,0,1),(57,1,61,56,0,1),(58,2,62,18,0,1),(59,2,63,22,0,1),(60,2,64,22,0,1),(61,1,65,156,0,1),(62,1,66,253,0,1),(63,1,67,129,0,1),(64,1,68,66,0,1),(65,1,69,36,0,1),(66,1,70,70,0,1),(67,1,71,36,0,1),(68,1,72,48,0,1),(69,1,73,34,0,1),(70,1,74,28,0,1),(71,1,75,28,0,1),(72,1,77,34,0,1),(73,4,76,25,0,1),(74,2,78,24,0,1),(75,2,79,24,0,1),(76,1,80,38,0,1),(77,2,81,10,0,1),(78,2,82,24,0,1),(79,2,83,24,0,1),(80,1,84,36,0,1),(81,2,85,24,0,1),(82,2,87,24,0,1),(83,2,86,24,0,1),(84,2,88,24,0,1),(85,1,89,70,0,1),(86,1,90,197,0,1),(87,2,91,24,0,1),(88,4,92,24,0,1),(89,2,93,24,0,1),(90,1,94,62,0,1),(91,2,95,24,0,1),(92,2,96,20,0,1),(93,2,98,12,0,1),(94,2,97,24,0,1),(95,2,99,22,0,1),(96,2,101,24,0,1),(97,2,100,24,0,1),(98,2,102,20,0,1),(99,2,103,24,0,1),(100,1,104,32,0,1),(101,2,105,10,0,1),(102,1,106,32,0,1),(103,2,107,24,0,1),(104,1,109,32,0,1),(105,1,108,320,0,1),(106,2,110,24,0,1),(107,2,111,12,0,1),(108,2,112,12,0,1),(109,1,113,40,0,1),(110,2,115,20,0,1),(111,1,114,260,0,1),(112,1,116,30,0,1),(113,2,117,12,0,1),(114,2,118,12,0,1),(115,1,119,156,0,1),(116,2,121,12,0,1),(117,1,120,30,0,1),(118,1,124,40,0,1),(119,2,123,12,0,1),(120,1,125,128,0,1),(121,1,126,40,0,1),(122,2,127,12,0,1),(123,2,128,12,0,1),(124,1,129,126,0,1),(125,2,130,18,0,1),(126,2,131,12,0,1),(127,2,132,24,0,1),(128,2,133,12,0,1),(129,2,134,16,0,1),(130,1,135,44,0,1),(131,2,136,12,0,1),(132,2,137,12,0,1),(133,1,138,44,0,1),(134,2,139,24,0,1),(135,2,140,12,0,1),(136,2,141,24,0,1),(137,1,142,36,0,1),(138,1,143,30,0,1),(139,2,144,24,0,1),(140,2,145,16,0,1),(141,2,146,8,0,1),(142,1,147,26,0,1),(143,2,148,24,0,1),(144,1,150,150,0,1),(145,1,152,28,0,1),(146,4,154,10,0,1),(147,1,155,190,0,1),(148,2,156,16,0,1),(149,1,158,190,0,1),(150,1,159,28,0,1),(151,1,160,30,0,1),(152,1,161,40,0,1),(153,2,162,18,0,1),(154,4,163,28,0,1),(155,1,164,40,0,1),(156,2,165,22,0,1),(157,1,166,70,0,1),(158,4,167,26,0,1),(159,4,168,24,0,1),(160,4,169,26,0,1),(161,2,170,12,0,1),(162,2,171,20,0,1),(163,1,172,40,0,1),(164,2,174,12,0,1),(165,1,173,28,0,1),(166,4,175,22,0,1),(167,1,176,28,0,1),(168,2,177,12,0,1),(169,2,178,22,0,1),(170,1,179,50,0,1),(171,2,180,12,0,1),(172,2,181,12,0,1),(173,4,182,12,0,1),(174,1,183,26,0,1),(175,2,184,12,0,1),(176,4,185,25,0,1),(177,2,186,12,0,1),(178,1,187,54,0,1),(179,1,189,40,0,1),(180,1,188,32,0,1),(181,2,190,12,0,1),(182,1,191,68,0,1),(183,2,192,12,0,1),(184,2,193,12,0,1),(185,2,194,12,0,1),(186,1,195,32,0,1),(187,1,196,32,0,1),(188,2,197,12,0,1),(189,1,198,36,0,1),(190,2,199,12,0,1),(191,1,200,54,0,1),(192,2,201,12,0,1),(193,1,202,36,0,1),(194,2,203,12,0,1),(195,1,205,32,0,1),(196,1,206,28,0,1),(197,2,208,12,0,1),(198,2,210,12,0,1),(199,1,209,28,0,1),(200,2,211,12,0,1),(201,1,212,70,0,1),(202,2,213,12,0,1),(203,2,214,21,0,1),(204,2,216,12,0,1),(205,1,215,32,0,1),(206,1,217,28,0,1),(207,2,218,12,0,1),(208,1,219,32,0,1),(209,2,220,12,0,1),(210,1,221,28,0,1),(211,2,222,12,0,1),(212,2,224,12,0,1),(213,1,223,28,0,1),(214,1,225,28,0,1),(215,1,227,77,0,1),(216,9,226,10,0,1),(217,1,228,49,0,1),(218,1,229,50,0,1),(219,2,230,12,0,1),(220,1,231,28,0,1),(221,1,233,145,0,1),(222,4,232,15,0,1),(223,2,234,12,0,1),(224,2,236,10,0,1),(225,1,237,48,0,1),(226,2,239,10,0,1),(227,1,238,28,0,1),(228,1,241,60,0,1),(229,1,242,28,0,1),(230,2,243,10,0,1),(231,2,246,18,0,1),(232,2,247,10,0,1),(233,2,249,21,0,1),(234,2,250,10,0,1),(235,2,251,10,0,1),(236,4,252,18,0,1),(237,1,253,35,0,1),(238,2,254,10,0,1),(239,1,255,28,0,1),(240,4,256,20,0,1),(241,2,257,10,0,1),(242,1,258,35,0,1),(243,4,259,31,0,1),(244,2,260,18,0,1),(245,2,261,10,0,1),(246,1,262,36,0,1),(247,2,263,10,0,1),(248,1,264,34,0,1),(249,1,265,36,0,1),(250,1,266,28,0,1),(251,1,267,36,0,1),(252,2,268,10,0,1),(253,1,269,28,0,1),(254,2,271,10,0,1),(255,1,272,33,0,1),(256,1,273,28,0,1),(257,1,274,28,0,1),(258,2,275,10,0,1),(259,1,276,28,0,1),(260,2,277,12,0,1),(261,1,278,28,0,1),(262,1,280,28,0,1),(263,2,279,10,0,1),(264,1,281,28,0,1),(265,2,282,18,0,1),(266,2,283,10,0,1),(267,2,285,15,0,1),(268,1,284,28,0,1),(269,4,286,12,0,1),(270,1,287,48,0,1),(271,4,288,12,0,1),(272,1,289,28,0,1),(273,4,290,12,0,1),(274,2,291,12,0,1),(275,2,292,14,0,1),(276,2,294,12,0,1),(277,2,293,20,0,1),(278,4,295,12,0,1),(279,2,296,12,0,1),(280,2,297,20,0,1),(281,4,298,26,0,1),(282,4,299,26,0,1),(283,1,300,25,0,1),(284,2,301,20,0,1),(285,4,302,26,0,1),(286,1,303,25,0,1),(287,2,304,12,0,1),(288,2,305,20,0,1),(289,1,307,25,0,1),(290,2,308,24,0,1),(291,4,309,36,0,1),(292,10,310,15,0,1),(293,4,311,36,0,1),(294,4,312,22,0,1),(295,4,313,22,0,1),(296,4,314,22,0,1),(297,4,315,15,0,1),(298,11,316,40,0,1),(299,2,317,12,0,1),(300,2,318,18,0,1),(301,2,319,18,0,1),(302,1,320,60,0,1),(303,12,321,20,0,1),(304,1,322,64,0,1),(305,1,323,36,0,1),(306,1,324,60,0,1),(307,1,325,30,0,1),(308,1,326,48,0,1),(309,1,327,30,0,1),(310,1,328,88,0,1),(311,2,329,12,0,1),(312,2,330,20,0,1),(313,1,331,44,0,1),(314,2,332,12,0,1),(315,2,333,18,0,1),(316,1,334,48,0,1),(317,2,335,12,0,1),(318,2,336,16,0,1),(319,2,337,16,0,1),(320,1,338,60,0,1),(321,2,339,22,0,1),(322,2,340,16,0,1),(323,1,341,120,0,1),(324,1,342,26,0,1),(325,1,343,46,0,1),(326,2,344,24,0,1),(327,1,345,66,0,1),(328,2,346,20,0,1),(329,1,347,45,0,1),(330,1,348,96,0,1),(331,1,349,25,0,1),(332,4,350,32,0,1),(333,1,351,40,0,1),(334,1,352,25,0,1),(335,1,353,32,0,1),(336,1,354,32,0,1),(337,1,355,32,0,1),(338,1,356,26,0,1),(339,1,357,32,0,1),(340,2,358,14,0,1),(341,1,359,32,0,1),(342,2,360,20,0,1),(343,2,361,12,0,1),(344,1,363,52,0,1),(345,2,362,12,0,1),(346,2,364,20,0,1),(347,1,366,56,0,1),(348,2,365,24,0,1),(349,1,367,62,0,1),(350,1,368,26,0,1),(351,1,369,54,0,1),(352,1,370,30,0,1),(353,2,371,18,0,1),(354,1,372,26,0,1),(355,1,373,26,0,1),(356,2,374,19,0,1),(357,1,375,120,0,1),(358,1,376,26,0,1),(359,1,377,216,0,1),(360,1,378,60,0,1),(361,1,379,40,0,1),(362,4,381,60,0,1),(363,1,382,26,0,1),(364,4,383,16,0,1),(365,1,380,40,0,1),(366,4,385,18,0,1),(367,18,384,24,0,1),(368,4,386,38,0,1),(369,18,387,24,0,1),(370,18,388,12,0,1),(371,18,390,12,0,1),(372,18,391,12,0,1),(373,2,392,8,0,1),(374,18,393,12,0,1),(375,4,394,16,0,1),(376,4,395,24,0,1),(377,1,396,40,0,1),(378,1,397,28,0,1),(379,18,398,10,0,1),(380,2,399,12,0,1),(381,2,401,12,0,1),(382,4,400,25,0,1),(383,2,402,24,0,1),(384,4,403,24,0,1),(385,1,404,30,0,1),(386,1,405,30,0,1),(387,18,406,16,0,1),(388,1,407,30,0,1),(389,18,409,14,0,1),(390,18,410,16,0,1),(391,18,411,2,0,1),(392,18,412,15,0,1),(393,1,414,30,0,1),(394,18,415,14,0,1),(395,1,417,64,0,1),(396,18,416,20,0,1),(397,1,419,50,0,1),(398,24,418,16,0,1),(399,2,420,12,0,1),(400,18,421,13,0,1),(401,1,422,30,0,1),(402,24,423,17,0,1),(403,2,424,12,0,1),(404,1,425,30,0,1),(405,2,426,12,0,1),(406,18,427,15,0,1),(407,2,428,30,0,1),(408,24,429,16,0,1),(409,18,430,17,0,1),(410,2,432,12,0,1),(411,18,431,13,0,1),(412,18,433,17,0,1),(413,2,434,12,0,1),(414,2,436,12,0,1),(415,18,435,14,0,1),(416,1,437,30,0,1),(417,1,438,30,0,1),(418,18,439,15,0,1),(419,2,440,12,0,1),(420,2,442,12,0,1),(421,24,441,21,0,1),(422,1,443,64,0,1),(423,24,444,24,0,1),(424,1,445,30,0,1),(425,2,446,12,0,1),(426,1,447,30,0,1),(427,24,448,14,0,1),(428,24,449,21,0,1),(429,18,450,12,0,1),(430,18,452,12,0,1),(431,24,451,15,0,1),(432,2,453,24,0,1),(433,24,454,10,0,1),(434,2,455,24,0,1),(435,2,456,24,0,1),(436,18,457,10,0,1),(437,18,458,10,0,1),(438,18,460,15,0,1),(439,4,464,10,0,1),(440,2,465,20,0,1),(441,2,469,24,0,1),(442,18,468,12,0,1),(443,4,471,18,0,1),(444,18,472,12,0,1),(445,18,474,20,0,1),(446,1,477,114,0,1),(447,18,478,28,0,1),(448,2,479,20,0,1),(449,18,480,20,0,1),(450,2,481,24,0,1),(451,4,482,30,0,1),(452,1,483,25,0,1),(453,18,484,19,0,1),(454,1,485,32,0,1),(455,18,486,12,0,1),(456,1,487,28,0,1),(457,1,488,28,0,1),(458,18,489,21,0,1),(459,4,490,14,0,1),(460,18,491,23,0,1),(461,2,492,12,0,1),(462,2,493,12,0,1),(463,18,494,19,0,1),(464,2,495,12,0,1),(465,18,497,16,0,1),(466,18,498,6,0,1),(467,1,499,30,0,1),(468,2,500,20,0,1),(469,1,501,86,0,1),(470,2,502,20,0,1),(471,4,503,30,0,1),(472,2,504,20,0,1),(473,4,505,30,0,1),(474,1,506,86,0,1),(475,2,507,20,0,1),(476,2,508,18,0,1),(477,1,509,30,0,1),(478,2,510,16,0,1),(479,1,511,30,0,1),(480,4,512,32,0,1),(481,1,513,35,0,1),(482,4,514,34,0,1),(483,2,515,18,0,1),(484,2,516,18,0,1),(485,1,517,32,0,1),(486,1,518,30,0,1),(487,1,519,34,0,1),(488,1,520,32,0,1),(489,1,521,70,0,1),(490,1,523,500,0,1),(491,1,524,250,0,1),(492,1,525,250,0,1),(493,1,526,32,0,1),(494,1,527,32,0,1),(495,1,529,32,0,1),(496,1,530,32,0,1),(497,1,531,28,0,1),(498,1,532,32,0,1),(499,1,533,48,0,1),(500,1,534,28,0,1),(501,4,535,30,0,1),(502,4,536,30,0,1),(503,1,537,32,0,1),(504,1,538,32,0,1),(505,1,539,32,0,1),(506,1,540,28,0,1),(507,1,541,32,0,1),(508,1,542,32,0,1),(509,1,543,48,0,1),(510,1,544,80,0,1),(511,1,545,200,0,1),(512,1,546,30,0,1),(513,1,547,48,0,1),(514,1,548,48,0,1),(515,1,549,48,0,1),(516,1,550,54,0,1),(517,1,551,48,0,1),(518,1,552,48,0,1),(519,1,553,28,0,1),(520,1,554,34,0,1),(521,1,555,48,0,1),(522,1,556,48,0,1),(523,2,557,22,0,1),(524,4,558,30,0,1),(525,1,559,48,0,1),(526,2,560,22,0,1),(527,1,561,48,0,1),(528,1,562,48,0,1),(529,1,563,32,0,1),(530,1,564,48,0,1),(531,1,565,48,0,1),(532,1,566,48,0,1),(533,1,567,48,0,1),(534,1,568,42,0,1),(535,1,569,32,0,1),(536,1,570,32,0,1),(537,1,571,48,0,1),(538,1,573,30,0,1),(539,1,574,25,0,1),(540,2,576,15,0,1),(541,1,577,25,0,1),(542,1,575,76,0,1),(543,4,578,22,0,1),(544,4,579,22,0,1),(545,1,580,30,0,1),(546,1,581,46,0,1),(547,1,582,52,0,1),(548,1,583,400,0,1),(549,1,585,230,0,1),(550,4,584,24,0,1),(551,2,586,16,0,1),(552,2,587,30,0,1),(553,1,590,70,0,1),(554,2,589,22,0,1),(555,2,592,15,0,1),(556,2,594,20,0,1),(557,2,595,30,0,1),(558,2,596,30,0,1),(559,2,597,30,0,1),(560,2,598,20,0,1),(561,2,599,30,0,1),(562,2,600,30,0,1),(563,2,601,30,0,1),(564,2,602,30,0,1),(565,2,604,30,0,1),(566,2,605,30,0,1),(567,2,608,25,0,1),(568,2,609,30,0,1),(569,1,610,100,0,1),(570,2,611,15,0,1),(571,1,613,70,0,1),(572,18,612,20,0,1),(573,2,615,36,0,1),(574,2,616,20,0,1),(575,2,617,26,0,1),(576,2,618,14,0,1),(577,2,619,16,0,1),(578,2,620,30,0,1),(579,4,621,25,0,1),(580,1,614,145,0,1),(581,2,622,20,0,1),(582,2,623,12,0,1),(583,1,624,145,0,1),(584,1,625,30,0,1),(585,1,626,42,0,1),(586,2,627,16,0,1),(587,1,628,35,0,1),(588,1,629,38,0,1),(589,4,630,12,0,1),(590,1,631,50,0,1),(591,2,633,15,0,1),(592,2,634,12,0,1),(593,2,635,15,0,1),(594,1,636,20,0,1),(595,2,637,15,0,1),(596,1,632,35,0,1),(597,1,638,28,0,1),(598,1,639,150,0,1),(599,1,640,200,0,1),(600,1,641,28,0,1),(601,1,642,200,0,1),(602,1,643,28,0,1),(603,1,644,45,0,1),(604,1,645,28,0,1),(605,1,646,500,0,1),(606,1,647,26,0,1),(607,1,648,72,0,1),(608,1,649,150,0,1),(609,1,650,100,0,1),(610,1,651,100,0,1),(611,4,652,32,0,1),(612,4,654,20,0,1),(613,2,655,30,0,1),(614,2,656,32,0,1),(615,2,657,40,0,1),(616,2,658,40,0,1),(617,2,659,40,0,1),(618,7,660,88,0,1),(619,2,661,32,0,1),(620,2,662,38,0,1),(621,2,663,30,0,1),(622,2,664,14,0,1),(623,7,665,88,0,1),(624,2,666,48,0,1),(625,2,667,48,0,1),(626,4,668,32,0,1),(627,2,669,32,0,1),(628,2,670,30,0,1),(629,2,671,32,0,1),(630,2,672,30,0,1),(631,2,673,40,0,1),(632,4,674,20,0,1),(633,1,653,26,0,1),(634,2,675,24,0,1),(635,2,676,24,0,1),(636,24,677,14,0,1),(637,24,588,30,0,1),(638,18,593,8,0,1),(639,24,603,18,0,1),(640,24,606,28,0,1),(641,24,607,28,0,1),(642,24,678,14,0,1),(643,24,679,12,0,1),(644,18,680,15,0,1),(645,2,681,38,0,1),(646,2,682,38,0,1),(647,18,683,15,0,1),(648,18,684,15,0,1),(649,18,685,15,0,1),(650,4,686,20,0,1),(651,18,528,20,0,1),(652,18,687,15,0,1),(653,18,688,15,0,1),(654,18,689,15,0,1),(655,18,572,15,0,1),(656,18,690,15,0,1),(657,18,691,30,0,1),(658,18,692,15,0,1),(659,18,693,30,0,1),(660,18,694,8,0,1),(661,18,695,15,0,1),(662,18,696,8,0,1),(663,18,697,15,0,1),(664,18,698,15,0,1),(665,18,701,20,0,1),(666,18,700,6,0,1),(667,7,699,60,0,1),(668,18,702,10,0,1),(669,7,703,38,0,1),(670,18,704,10,0,1),(671,18,705,6,0,1),(672,18,706,10,0,1),(673,7,707,88,0,1),(674,18,708,12,0,1),(675,18,709,6,0,1),(676,18,711,10,0,1),(677,2,710,40,0,1),(678,18,712,10,0,1),(679,18,713,15,0,1),(680,18,714,10,0,1),(681,2,716,40,0,1),(682,18,715,10,0,1),(683,18,717,10,0,1),(684,18,718,20,0,1),(685,18,719,6,0,1),(686,18,720,20,0,1),(687,18,721,6,0,1),(688,18,723,6,0,1),(689,7,722,88,0,1),(690,18,724,15,0,1),(691,18,725,10,0,1),(692,2,726,38,0,1),(693,18,727,2,0,1),(694,18,728,2,0,1),(695,18,729,8,0,1),(696,18,730,4,0,1),(697,18,731,8,0,1),(698,2,732,20,0,1),(699,18,733,14,0,1),(700,18,734,15,0,1),(701,18,735,10,0,1),(702,18,736,6,0,1),(703,18,737,18,0,1),(704,18,738,20,0,1),(705,18,739,9,0,1),(706,18,740,18,0,1),(707,24,741,30,0,1),(708,24,742,23,0,1),(709,24,743,15,0,1),(710,7,744,88,0,1),(711,24,745,15,0,1),(712,24,746,15,0,1),(713,2,747,48,0,1),(714,18,496,13,0,1),(715,2,748,48,0,1),(716,2,749,25,0,1),(717,4,750,20,0,1),(718,7,751,32,0,1),(719,7,752,38,0,1),(720,7,753,30,0,1),(721,24,754,15,0,1),(722,24,755,16,0,1),(723,24,756,15,0,1),(724,24,757,15,0,1),(725,24,758,12,0,1),(726,2,759,22,0,1),(727,2,760,30,0,1),(728,2,761,22,0,1),(729,2,762,20,0,1),(730,2,763,20,0,1),(731,2,764,18,0,1),(732,18,765,20,0,1),(733,18,767,21,0,1),(734,2,766,18,0,1),(735,2,768,15,0,1),(736,18,769,8,0,1),(737,2,770,15,0,1),(738,18,771,12,0,1),(739,15,772,24,0,1),(740,18,774,15,0,1),(741,2,773,12,0,1),(742,15,775,12,0,1),(743,18,776,7,0,1),(744,15,777,24,0,1),(745,4,778,22,0,1),(746,15,780,12,0,1),(747,4,779,20,0,1),(748,4,781,20,0,1),(749,15,782,12,0,1),(750,15,783,24,0,1),(751,4,784,20,0,1),(752,18,785,11,0,1),(753,15,786,20,0,1),(754,18,787,20,0,1),(755,15,788,10,0,1),(756,15,789,30,0,1),(757,18,790,13,0,1),(758,15,791,10,0,1),(759,18,792,11,0,1),(760,15,793,10,0,1),(761,18,794,9,0,1),(762,15,795,10,0,1),(763,18,796,6,0,1),(764,15,797,10,0,1),(765,18,798,12,0,1),(766,15,799,20,0,1),(767,18,800,6,0,1),(768,15,801,20,0,1),(769,18,802,18,0,1),(770,15,803,20,0,1),(771,15,804,20,0,1),(772,18,805,8,0,1),(773,15,807,10,0,1),(774,18,806,6,0,1),(775,18,809,8,0,1),(776,15,808,20,0,1),(777,15,810,20,0,1),(778,15,811,20,0,1),(779,7,812,92,0,1),(780,15,813,10,0,1),(781,7,814,30,0,1),(782,7,815,46,0,1),(783,7,816,32,0,1),(784,15,817,10,0,1),(785,15,818,10,0,1),(786,15,820,10,0,1),(787,24,819,16,0,1),(788,15,821,10,0,1),(789,15,823,10,0,1),(790,24,822,16,0,1),(791,15,824,10,0,1),(792,7,825,40,0,1),(793,15,826,10,0,1),(794,15,827,10,0,1),(795,4,828,20,0,1),(796,15,829,10,0,1),(797,15,830,10,0,1),(798,4,831,32,0,1),(799,18,832,9,0,1),(800,15,833,10,0,1),(801,18,834,12,0,1),(802,4,835,38,0,1),(803,18,836,12,0,1),(804,7,837,88,0,1),(805,1,839,48,0,1),(806,18,838,9,0,1),(807,18,840,8,0,1),(808,18,842,8,0,1),(809,18,843,9,0,1),(810,18,844,22,0,1),(811,18,845,11,0,1),(812,18,846,7,0,1),(813,7,841,120,0,1),(814,24,847,30,0,1),(815,15,848,10,0,1),(816,4,849,38,0,1),(817,24,850,30,0,1),(818,15,851,10,0,1),(819,15,852,20,0,1),(820,18,853,11,0,1),(821,15,854,10,0,1),(822,18,855,24,0,1),(823,7,856,88,0,1),(824,4,857,32,0,1),(825,15,858,20,0,1),(826,15,859,20,0,1),(827,15,860,20,0,1),(828,4,861,32,0,1),(829,15,862,20,0,1),(830,15,863,10,0,1),(831,7,864,88,0,1),(832,7,865,46,0,1),(833,7,866,30,0,1),(834,18,867,34,0,1),(835,7,868,92,0,1),(836,1,869,25,0,1),(837,1,870,30,0,1),(838,1,872,30,0,1),(839,7,871,92,0,1),(840,1,873,30,0,1),(841,7,874,38,0,1),(842,1,875,30,0,1),(843,4,876,20,0,1),(844,24,877,15,0,1),(845,24,878,15,0,1),(846,24,879,15,0,1),(847,24,880,15,0,1),(848,7,881,66,0,1),(849,24,882,30,0,1),(850,18,883,12,0,1),(851,18,884,12,0,1),(852,18,885,12,0,1),(853,18,886,12,0,1),(854,18,887,12,0,1),(855,18,888,12,0,1),(856,18,889,12,0,1),(857,18,122,10,0,1),(858,18,149,11,0,1),(859,14,151,10,0,1),(860,18,153,28,0,1),(861,18,157,20,0,1),(862,18,459,10,0,1),(863,18,461,12,0,1),(864,18,462,12,0,1),(865,18,463,12,0,1),(866,18,470,10,0,1),(867,1,522,100,0,1),(868,24,408,20,0,1),(869,24,413,8,0,1),(870,24,37,15,0,1),(871,18,48,25,0,1),(872,18,53,20,0,1),(873,18,54,20,0,1),(874,1,890,40,0,1),(875,1,891,25,0,1),(876,1,892,25,0,1),(877,1,893,250,0,1),(878,1,894,145,0,1),(879,1,895,145,0,1),(880,1,896,60,0,1),(881,1,897,50,0,1),(882,1,898,65,0,1),(883,1,899,65,0,1),(884,1,900,90,0,1),(885,1,901,50,0,1),(886,1,902,32,0,1),(887,1,903,32,0,1),(888,1,904,32,0,1),(889,1,905,32,0,1),(890,1,906,32,0,1),(891,1,907,32,0,1),(892,1,908,32,0,1),(893,1,909,32,0,1),(894,1,910,32,0,1),(895,1,911,32,0,1),(896,1,912,32,0,1),(897,1,913,32,0,1),(898,1,914,32,0,1),(899,1,915,32,0,1),(900,1,916,32,0,1),(901,1,917,32,0,1),(902,1,918,32,0,1),(903,2,919,16,0,1),(904,2,920,16,0,1),(905,2,921,16,0,1),(906,2,922,16,0,1),(907,2,923,16,0,1),(908,2,924,16,0,1),(909,2,925,16,0,1),(910,4,926,18,0,1),(911,4,927,18,0,1),(912,4,928,31,0,1),(913,1,929,25,0,1),(914,4,929,25,0,0),(915,4,930,18,0,1),(916,4,931,18,0,1),(917,2,932,15,0,1),(918,2,933,15,0,1),(919,2,934,15,0,1),(920,1,935,100,0,1),(921,1,937,50,0,1),(922,1,938,40,0,1),(923,1,939,54,0,1),(924,1,940,40,0,1),(925,2,941,20,0,1),(926,2,942,20,0,1),(927,1,943,25,0,1),(928,2,944,16,0,1),(929,4,945,25,0,1),(930,2,946,22,0,1),(931,2,947,20,0,1),(932,1,948,38,0,1),(933,4,949,25,0,1),(934,2,950,16,0,1),(935,2,951,10,0,1),(936,2,952,12,0,1),(937,2,953,10,0,1),(938,1,954,60,0,1),(939,2,955,18,0,1),(940,2,956,12,0,1),(941,1,957,30,0,1),(942,1,958,30,0,1),(943,2,959,20,0,1),(944,2,960,20,0,1),(945,2,961,20,0,1),(946,2,962,20,0,1),(947,2,963,20,0,1),(948,2,964,20,0,1),(949,2,965,20,0,1),(950,2,966,12,0,1),(951,2,967,20,0,1),(952,2,968,20,0,1),(953,2,969,20,0,1),(954,2,970,20,0,1),(955,2,971,20,0,1),(956,2,972,20,0,1),(957,1,973,30,0,1),(958,1,974,30,0,1),(959,2,975,20,0,1),(960,2,976,20,0,1),(961,2,977,20,0,1),(962,2,978,20,0,1),(963,2,979,20,0,1),(964,2,980,20,0,1),(965,2,981,20,0,1),(966,2,982,8,0,1),(967,1,983,30,0,1),(968,1,984,40,0,1),(969,1,985,40,0,1),(970,1,986,40,0,1),(971,1,987,40,0,1),(972,1,988,40,0,1),(973,1,989,40,0,1),(974,1,990,40,0,1),(975,1,991,40,0,1),(976,1,992,40,0,1),(977,1,993,40,0,1),(978,1,994,40,0,1),(979,1,995,40,0,1),(980,1,996,40,0,1),(981,18,997,40,0,1),(982,1,998,60,0,1),(983,1,999,60,0,1),(984,1,1000,100,0,1),(985,2,1001,20,0,1),(986,2,1002,20,0,1),(987,2,1003,20,0,1),(988,2,1004,20,0,1),(989,4,1005,20,0,1),(990,4,1006,20,0,1),(991,4,1007,20,0,1),(992,4,1008,20,0,1),(993,1,1009,150,0,1),(994,1,1010,150,0,1),(995,1,1011,300,0,1),(996,11,204,25,0,1),(997,10,207,20,0,1),(998,18,235,20,0,1),(999,18,240,15,0,1),(1000,18,244,20,0,1),(1001,18,245,12,0,1),(1002,18,248,13,0,1),(1003,13,270,9,0,1),(1004,2,1012,20,0,1),(1005,2,1013,12,0,1),(1006,2,1014,20,0,1),(1007,2,1015,20,0,1),(1008,1,1016,80,0,1),(1009,1,1017,45,0,1),(1010,1,1018,34,0,1),(1011,1,1019,40,0,1),(1012,1,1020,45,0,1),(1013,1,1021,28,0,1),(1014,1,1022,33,0,1),(1015,1,1023,28,0,1),(1016,4,1024,25,0,1),(1017,4,1025,25,0,1),(1018,1,1026,41,0,1),(1019,2,1027,10,0,1),(1020,1,1028,48,0,1),(1021,1,1029,45,0,1),(1022,1,1030,42,0,1),(1023,1,1031,51,0,1),(1024,1,1032,41,0,1),(1025,1,1033,32,0,1),(1026,1,1034,45,0,1),(1027,1,1035,35,0,1),(1028,1,1036,45,0,1),(1029,2,1037,18,0,1),(1030,1,1038,27,0,1),(1031,1,1039,27,0,1),(1032,1,1040,27,0,1),(1033,2,1041,25,0,1),(1034,2,1042,18,0,1),(1035,2,1043,14,0,1),(1036,1,1044,30,0,1),(1037,1,1045,30,0,1),(1038,2,1046,22,0,1),(1039,1,1047,31,0,1),(1040,2,1048,18,0,1),(1041,2,1049,17,0,1),(1042,2,1050,18,0,1),(1043,2,1051,24,0,1),(1044,2,1052,12,0,1),(1045,2,1053,12,0,1),(1046,4,1054,33,0,1),(1047,4,1055,20,0,1),(1048,4,1056,65,0,1),(1049,18,473,12,0,1),(1050,1,1057,106,0,1),(1051,2,1058,20,0,1),(1052,2,1059,10,0,1),(1053,2,1061,46,0,1),(1054,1,1060,26,0,1),(1055,2,1062,46,0,1),(1056,2,1063,46,0,1),(1057,2,1064,24,0,1),(1058,2,1065,46,0,1),(1059,2,1066,26,0,1),(1060,2,1068,26,0,1),(1061,2,1067,10,0,1),(1062,2,1069,26,0,1),(1063,2,1070,25,0,1),(1064,2,1071,25,0,1),(1065,4,466,12,0,1),(1066,2,1073,20,0,1),(1067,4,467,12,0,1),(1068,2,1072,24,0,1),(1069,2,1074,24,0,1),(1070,2,1075,25,0,1),(1071,2,1076,10,0,1),(1072,2,1077,20,0,1),(1073,24,1078,12,0,1),(1074,2,1079,16,0,1),(1075,24,1080,12,0,1),(1076,24,1081,12,0,1),(1077,24,1082,12,0,1),(1078,2,1083,26,0,1),(1079,4,1084,20,0,1),(1080,2,1085,26,0,1),(1081,2,1086,26,0,1),(1082,2,1087,24,0,1),(1083,4,1088,12,0,1),(1084,2,1089,20,0,1),(1085,2,1090,20,0,1),(1086,24,475,10,0,1),(1087,24,1092,12,0,1),(1088,2,1091,20,0,1),(1089,24,476,16,0,1),(1090,4,1093,10,0,1),(1091,4,1094,11,0,1),(1092,2,1095,20,0,1),(1093,4,1096,16,0,1),(1094,2,1097,20,0,1),(1095,2,1098,26,0,1),(1096,1,1099,30,0,1),(1097,2,1100,20,0,1),(1098,2,1101,26,0,1),(1099,2,1102,16,0,1),(1100,2,1103,26,0,1),(1101,1,1104,50,0,1),(1102,2,1105,26,0,1),(1103,2,1106,24,0,1),(1104,2,1107,16,0,1),(1105,2,1108,20,0,1),(1106,2,1109,20,0,1),(1107,1,1110,25,0,1),(1108,2,1111,20,0,1),(1109,24,1112,12,0,1),(1110,24,1113,12,0,1),(1111,3,1114,26,0,1),(1112,2,1115,10,0,1),(1113,3,1116,26,0,1),(1114,3,1117,26,0,1),(1115,3,1118,26,0,1),(1116,2,1119,12,0,1),(1117,2,1120,24,0,1),(1118,2,1121,20,0,1),(1119,1,1122,96,0,1),(1120,2,1123,20,0,1),(1121,24,1124,16,0,1),(1122,24,1125,16,0,1),(1123,24,1126,16,0,1),(1124,24,1127,16,0,1),(1125,24,1128,16,0,1),(1126,2,1129,26,0,1),(1127,2,1130,16,0,1),(1128,2,1131,26,0,1),(1129,2,1133,26,0,1),(1130,1,1134,25,0,1),(1131,2,1135,26,0,1),(1132,2,1136,24,0,1),(1133,1,1137,25,0,1),(1134,4,1138,26,0,1),(1135,2,1132,16,0,1),(1136,1,1139,50,0,1),(1137,4,1140,26,0,1),(1138,1,1141,25,0,1),(1139,1,1142,50,0,1),(1140,2,1143,12,0,1),(1141,2,1144,24,0,1),(1142,2,1145,10,0,1),(1143,2,1146,24,0,1),(1144,2,1147,10,0,1),(1145,2,1148,24,0,1),(1146,2,1149,10,0,1),(1147,2,1150,10,0,1),(1148,2,1151,10,0,1),(1149,2,1152,20,0,1),(1150,2,1153,16,0,1),(1151,2,1154,24,0,1),(1152,2,1155,20,0,1),(1153,2,1156,10,0,1),(1154,2,1157,10,0,1),(1155,2,1158,20,0,1),(1156,2,1159,10,0,1),(1157,1,1160,50,0,1),(1158,2,1161,10,0,1),(1159,2,1162,14,0,1),(1160,1,1163,25,0,1),(1161,2,1164,10,0,1),(1162,1,1166,30,0,1),(1163,2,1165,50,0,1),(1164,1,1167,25,0,1),(1165,2,1168,12,0,1),(1166,1,1169,30,0,1),(1167,1,1170,25,0,1),(1168,2,1171,12,0,1),(1169,1,1173,25,0,1),(1170,2,1172,50,0,1),(1171,18,1174,8,0,1),(1172,2,1175,24,0,1),(1173,2,1176,12,0,1),(1174,1,1177,100,0,1),(1175,1,1178,100,0,1),(1176,2,1179,10,0,1),(1177,1,1180,100,0,1),(1178,1,1181,100,0,1),(1179,2,1182,24,0,1),(1180,2,1183,24,0,1),(1181,2,1185,40,0,1),(1182,2,1184,10,0,1),(1183,2,1186,40,0,1),(1184,1,1188,225,0,1),(1185,2,1187,14,0,1),(1186,2,1189,50,0,1),(1187,2,1191,20,0,1),(1188,1,1192,32,0,1),(1189,2,1190,20,0,1),(1190,2,1193,20,0,1),(1191,2,1194,40,0,1),(1192,2,1195,14,0,1),(1193,2,1196,40,0,1),(1194,4,1197,17,0,1),(1195,4,1199,17,0,1),(1196,2,1198,10,0,1),(1197,4,1200,18,0,1),(1198,1,1201,225,0,1),(1199,2,1202,10,0,1),(1200,2,1203,40,0,1),(1201,2,1204,20,0,1),(1202,1,1205,50,0,1),(1203,2,1206,40,0,1),(1204,2,1207,10,0,1),(1205,1,1208,225,0,1),(1206,2,1210,20,0,1),(1207,2,1209,10,0,1),(1208,2,1211,20,0,1),(1209,2,1212,40,0,1),(1210,2,1213,40,0,1),(1211,3,1214,12,0,1),(1212,3,1215,11,0,1),(1213,1,1216,30,0,1),(1214,1,1217,30,0,1),(1215,1,1218,30,0,1),(1216,1,1219,30,0,1),(1217,1,1220,30,0,1),(1218,1,1221,28,0,1),(1219,1,1222,195,0,1),(1220,1,1223,195,0,1),(1221,1,1224,90,0,1),(1222,1,1225,30,0,1),(1223,1,1226,110,0,1),(1224,4,1227,25,0,1),(1225,1,1228,235,0,1),(1226,1,1229,90,0,1),(1227,1,1230,210,0,1),(1228,4,1231,17,0,1),(1229,4,1232,15,0,1),(1230,2,1233,10,0,1),(1231,2,1234,40,0,1),(1232,2,1235,10,0,1),(1233,2,1236,40,0,1),(1234,2,1237,40,0,1),(1235,2,1238,40,0,1),(1236,2,1239,30,0,1),(1237,2,1240,28,0,1),(1238,2,1241,52,0,1),(1239,4,1242,20,0,1),(1240,2,1243,50,0,1),(1241,2,1244,36,0,1),(1242,1,1245,72,0,1),(1243,4,1246,20,0,1),(1244,2,1247,32,0,1),(1245,2,1248,14,0,1),(1246,2,1249,12,0,1),(1247,2,1250,10,0,1),(1248,4,1251,20,0,1),(1249,24,1252,15,0,1),(1250,2,1253,54,0,1),(1251,2,1254,14,0,1),(1252,2,1255,55,0,1),(1253,2,1256,26,0,1),(1254,2,1257,26,0,1),(1255,4,1258,28,0,1),(1256,2,1259,28,0,1),(1257,2,1260,32,0,1),(1258,2,1261,36,0,1),(1259,2,1262,48,0,1),(1260,2,1263,54,0,1),(1261,2,1264,34,0,1),(1262,2,1265,40,0,1),(1263,2,1266,26,0,1),(1264,2,1267,24,0,1),(1265,2,1268,26,0,1),(1266,4,1269,13,0,1),(1267,2,1270,30,0,1),(1268,2,1271,30,0,1),(1269,2,1272,32,0,1),(1270,2,1273,24,0,1),(1271,2,1274,24,0,1),(1272,2,1275,36,0,1),(1273,2,1276,24,0,1),(1274,2,1277,24,0,1),(1275,8,1278,50,0,1),(1276,2,1279,26,0,1),(1277,2,1280,28,0,1),(1278,2,1281,30,0,1),(1279,2,1282,30,0,1),(1280,2,1283,32,0,1),(1281,2,1284,34,0,1),(1282,2,1285,30,0,1),(1283,2,1286,28,0,1),(1284,15,1287,15,0,1),(1285,15,1288,18,0,1),(1286,24,1289,15,0,1),(1287,2,1290,26,0,1),(1288,2,1291,26,0,1),(1289,24,1292,15,0,1),(1290,2,1293,26,0,1),(1291,1,1294,60,0,1),(1292,2,1295,28,0,1),(1293,2,1296,26,0,1),(1294,2,1297,26,0,1),(1295,4,1298,16,0,1),(1296,4,1299,24,0,1),(1297,4,1300,24,0,1),(1298,4,1301,24,0,1),(1299,4,1302,23,0,1),(1300,1,1303,52,0,1),(1301,1,1304,42,0,1),(1302,1,1305,44,0,1),(1303,2,1306,24,0,1),(1304,2,1307,24,0,1),(1305,2,1308,24,0,1),(1306,2,1309,24,0,1),(1307,1,1310,225,0,1),(1308,2,1311,24,0,1),(1309,2,1312,24,0,1),(1310,2,1313,12,0,1),(1311,2,1314,24,0,1),(1312,2,1315,24,0,1),(1313,4,1316,33,0,1),(1314,2,1317,40,0,1),(1315,2,1318,40,0,1),(1316,2,1319,28,0,1),(1317,1,1320,100,0,1),(1318,1,1321,100,0,1),(1319,4,1322,20,0,1),(1320,1,1323,36,0,1),(1321,1,1324,36,0,1),(1322,2,1325,24,0,1),(1323,1,1326,26,0,1),(1324,2,1327,20,0,1),(1325,2,1328,20,0,1),(1326,2,1329,20,0,1),(1327,4,1330,20,0,1),(1328,4,1331,20,0,1),(1329,4,1332,20,0,1),(1330,1,1333,42,0,1),(1331,2,1334,24,0,1),(1332,1,1335,30,0,1),(1333,2,1336,14,0,1),(1334,2,1337,24,0,1),(1335,4,1338,20,0,1),(1336,2,1339,24,0,1),(1337,2,1340,24,0,1),(1338,2,1341,24,0,1),(1339,2,1342,24,0,1),(1340,2,1343,24,0,1),(1341,1,1344,50,0,1),(1342,2,1345,25,0,1),(1343,2,1346,18,0,1),(1344,2,1347,10,0,1),(1345,2,1348,20,0,1),(1346,18,1348,20,0,0),(1347,18,1344,50,0,0),(1348,2,1349,10,0,1),(1349,1,1350,40,0,1),(1350,18,1350,40,0,0),(1351,18,1351,10,0,1),(1352,18,1352,8,0,1),(1353,18,1353,6,0,1),(1354,1,1354,70,0,1),(1355,2,1355,30,0,1),(1356,4,1356,30,0,1),(1357,2,1357,40,0,1),(1358,1,1358,56,0,1),(1359,2,1359,30,0,1),(1360,2,1360,40,0,1),(1361,2,1361,40,0,1),(1362,2,1362,12,0,1),(1363,1,1363,56,0,1),(1364,2,1364,30,0,1),(1365,2,1365,30,0,1),(1366,2,1366,30,0,1),(1367,2,1367,46,0,1),(1368,4,1368,30,0,1);
/*!40000 ALTER TABLE `room_capacity_type_pivot` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `room_configuration`
--

DROP TABLE IF EXISTS `room_configuration`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `room_configuration` (
  `room_configuration_id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `is_deleted` tinyint(1) NOT NULL DEFAULT 0,
  PRIMARY KEY (`room_configuration_id`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8 COLLATE=utf8_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `room_configuration`
--

LOCK TABLES `room_configuration` WRITE;
/*!40000 ALTER TABLE `room_configuration` DISABLE KEYS */;
/*!40000 ALTER TABLE `room_configuration` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `room_equipment_pivot`
--

DROP TABLE IF EXISTS `room_equipment_pivot`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `room_equipment_pivot` (
  `room_equipment_pivot_id` int(10) unsigned NOT NULL AUTO_INCREMENT COMMENT 'Оборудование аудитории (сводная таблица)',
  `equipment_id` int(10) unsigned NOT NULL COMMENT 'Оборудование',
  `room_id` int(10) unsigned NOT NULL COMMENT 'Аудитория',
  `quantity` int(11) NOT NULL COMMENT 'Количество',
  `comment` varchar(255) DEFAULT NULL COMMENT 'Комментарий',
  `equipment_status_id` int(11) NOT NULL COMMENT 'Статус оборудования',
  `is_deleted` tinyint(1) NOT NULL DEFAULT 0 COMMENT 'Метка на удаление',
  `is_2020` tinyint(1) NOT NULL DEFAULT 0,
  PRIMARY KEY (`room_equipment_pivot_id`),
  KEY `room_equipment_pivot_fk_1_idx` (`equipment_id`),
  KEY `room_equipment_pivot_fk_2_idx` (`room_id`),
  KEY `room_equipment_pivot_fk_3_idx` (`equipment_status_id`),
  CONSTRAINT `room_equipment_pivot_fk_1` FOREIGN KEY (`equipment_id`) REFERENCES `equipment` (`equipment_id`),
  CONSTRAINT `room_equipment_pivot_fk_2` FOREIGN KEY (`room_id`) REFERENCES `room` (`room_id`),
  CONSTRAINT `room_equipment_pivot_fk_3` FOREIGN KEY (`equipment_status_id`) REFERENCES `equipment_status` (`equipment_status_id`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8 COLLATE=utf8_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `room_equipment_pivot`
--

LOCK TABLES `room_equipment_pivot` WRITE;
/*!40000 ALTER TABLE `room_equipment_pivot` DISABLE KEYS */;
INSERT INTO `room_equipment_pivot` VALUES (1,1,1012,1,'',1,0,0),(2,1,1014,1,'',1,0,0),(3,1,1015,1,'',1,0,0);
/*!40000 ALTER TABLE `room_equipment_pivot` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `room_flooring_type`
--

DROP TABLE IF EXISTS `room_flooring_type`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `room_flooring_type` (
  `room_flooring_type_id` int(11) NOT NULL,
  `name` varchar(255) NOT NULL,
  PRIMARY KEY (`room_flooring_type_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8 COLLATE=utf8_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `room_flooring_type`
--

LOCK TABLES `room_flooring_type` WRITE;
/*!40000 ALTER TABLE `room_flooring_type` DISABLE KEYS */;
INSERT INTO `room_flooring_type` VALUES (1,'Линолеум'),(2,'Паркет'),(3,'Плитка');
/*!40000 ALTER TABLE `room_flooring_type` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `room_illumination_type`
--

DROP TABLE IF EXISTS `room_illumination_type`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `room_illumination_type` (
  `room_illumination_type_id` int(11) NOT NULL,
  `name` varchar(255) NOT NULL,
  PRIMARY KEY (`room_illumination_type_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8 COLLATE=utf8_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `room_illumination_type`
--

LOCK TABLES `room_illumination_type` WRITE;
/*!40000 ALTER TABLE `room_illumination_type` DISABLE KEYS */;
INSERT INTO `room_illumination_type` VALUES (1,'Солнечная сторона'),(2,'Теневая сторона'),(3,'Средняя освещенность'),(4,'Без окон');
/*!40000 ALTER TABLE `room_illumination_type` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `room_repair_request`
--

DROP TABLE IF EXISTS `room_repair_request`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `room_repair_request` (
  `room_repair_request_id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `room_id` int(10) unsigned NOT NULL,
  `repair_request_status_id` int(10) unsigned NOT NULL,
  `text` mediumtext NOT NULL,
  `is_deleted` tinyint(1) NOT NULL DEFAULT 0,
  `created_at` int(11) DEFAULT NULL,
  `updated_at` int(11) DEFAULT NULL,
  `repair_request_type_id` int(11) NOT NULL,
  PRIMARY KEY (`room_repair_request_id`),
  KEY `room_repair_request_fk_1_idx` (`repair_request_status_id`),
  KEY `room_repair_request_fk_2_idx` (`room_id`),
  KEY `room_repair_request_fk_3_idx` (`repair_request_type_id`),
  CONSTRAINT `room_repair_request_fk_1` FOREIGN KEY (`repair_request_status_id`) REFERENCES `repair_request_status` (`repair_request_status_id`),
  CONSTRAINT `room_repair_request_fk_2` FOREIGN KEY (`room_id`) REFERENCES `room` (`room_id`),
  CONSTRAINT `room_repair_request_fk_3` FOREIGN KEY (`repair_request_type_id`) REFERENCES `repair_request_type` (`repair_request_type_id`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8 COLLATE=utf8_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `room_repair_request`
--

LOCK TABLES `room_repair_request` WRITE;
/*!40000 ALTER TABLE `room_repair_request` DISABLE KEYS */;
/*!40000 ALTER TABLE `room_repair_request` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `room_room_configuration_pivot`
--

DROP TABLE IF EXISTS `room_room_configuration_pivot`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `room_room_configuration_pivot` (
  `room_room_configuration_pivot_id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `room_id` int(10) unsigned NOT NULL,
  `room_configuration_id` int(10) unsigned NOT NULL,
  `is_deleted` tinyint(1) NOT NULL DEFAULT 0,
  PRIMARY KEY (`room_room_configuration_pivot_id`),
  KEY `room_room_configuration_pivot_fk_1_idx` (`room_id`),
  KEY `room_room_configuration_pivot_fk_2_idx` (`room_configuration_id`),
  CONSTRAINT `room_room_configuration_pivot_fk_1` FOREIGN KEY (`room_id`) REFERENCES `room` (`room_id`),
  CONSTRAINT `room_room_configuration_pivot_fk_2` FOREIGN KEY (`room_configuration_id`) REFERENCES `room_configuration` (`room_configuration_id`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8 COLLATE=utf8_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `room_room_configuration_pivot`
--

LOCK TABLES `room_room_configuration_pivot` WRITE;
/*!40000 ALTER TABLE `room_room_configuration_pivot` DISABLE KEYS */;
/*!40000 ALTER TABLE `room_room_configuration_pivot` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `room_status`
--

DROP TABLE IF EXISTS `room_status`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `room_status` (
  `room_status_id` int(11) NOT NULL COMMENT 'Статус аудитории',
  `name` varchar(255) DEFAULT NULL COMMENT 'Название',
  PRIMARY KEY (`room_status_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8 COLLATE=utf8_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `room_status`
--

LOCK TABLES `room_status` WRITE;
/*!40000 ALTER TABLE `room_status` DISABLE KEYS */;
INSERT INTO `room_status` VALUES (1,'В рабочем состоянии'),(2,'Не в рабочем состоянии');
/*!40000 ALTER TABLE `room_status` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `room_system_repair_pivot`
--

DROP TABLE IF EXISTS `room_system_repair_pivot`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `room_system_repair_pivot` (
  `room_system_repair_pivot_id` int(11) NOT NULL AUTO_INCREMENT,
  `room_id` int(10) unsigned NOT NULL,
  `room_system_repair_status_id` int(11) NOT NULL,
  `room_system_type_id` int(11) NOT NULL,
  `comment` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`room_system_repair_pivot_id`),
  KEY `room_system_repair_pivot_fk_1_idx` (`room_id`),
  KEY `room_system_repair_pivot_fk_2_idx` (`room_system_repair_status_id`),
  KEY `room_system_repair_pivot_fk_3_idx` (`room_system_type_id`),
  CONSTRAINT `room_system_repair_pivot_fk_1` FOREIGN KEY (`room_id`) REFERENCES `room` (`room_id`),
  CONSTRAINT `room_system_repair_pivot_fk_2` FOREIGN KEY (`room_system_repair_status_id`) REFERENCES `room_system_repair_status` (`room_system_repair_status_id`),
  CONSTRAINT `room_system_repair_pivot_fk_3` FOREIGN KEY (`room_system_type_id`) REFERENCES `room_system_type` (`room_system_type_id`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8 COLLATE=utf8_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `room_system_repair_pivot`
--

LOCK TABLES `room_system_repair_pivot` WRITE;
/*!40000 ALTER TABLE `room_system_repair_pivot` DISABLE KEYS */;
/*!40000 ALTER TABLE `room_system_repair_pivot` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `room_system_repair_status`
--

DROP TABLE IF EXISTS `room_system_repair_status`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `room_system_repair_status` (
  `room_system_repair_status_id` int(11) NOT NULL,
  `name` varchar(255) NOT NULL,
  PRIMARY KEY (`room_system_repair_status_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8 COLLATE=utf8_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `room_system_repair_status`
--

LOCK TABLES `room_system_repair_status` WRITE;
/*!40000 ALTER TABLE `room_system_repair_status` DISABLE KEYS */;
INSERT INTO `room_system_repair_status` VALUES (1,'Ремонт не нужен'),(2,'Нужен мелкий ремонт'),(3,'Нужен ремонт'),(4,'Требуется замена');
/*!40000 ALTER TABLE `room_system_repair_status` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `room_system_type`
--

DROP TABLE IF EXISTS `room_system_type`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `room_system_type` (
  `room_system_type_id` int(11) NOT NULL,
  `name` varchar(255) NOT NULL,
  PRIMARY KEY (`room_system_type_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8 COLLATE=utf8_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `room_system_type`
--

LOCK TABLES `room_system_type` WRITE;
/*!40000 ALTER TABLE `room_system_type` DISABLE KEYS */;
INSERT INTO `room_system_type` VALUES (1,'Окна'),(2,'Двери'),(3,'Напольное покрытие'),(4,'Потолок'),(5,'Стены'),(6,'Вентиляция'),(7,'Кондиционирование'),(8,'Электропроводка'),(9,'Освещение'),(10,'Отопление');
/*!40000 ALTER TABLE `room_system_type` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `room_type`
--

DROP TABLE IF EXISTS `room_type`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `room_type` (
  `room_type_id` int(10) unsigned NOT NULL,
  `name` varchar(255) NOT NULL,
  PRIMARY KEY (`room_type_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8 COLLATE=utf8_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `room_type`
--

LOCK TABLES `room_type` WRITE;
/*!40000 ALTER TABLE `room_type` DISABLE KEYS */;
INSERT INTO `room_type` VALUES (1,'Аудитория');
/*!40000 ALTER TABLE `room_type` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `room_unit_pivot`
--

DROP TABLE IF EXISTS `room_unit_pivot`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `room_unit_pivot` (
  `room_unit_pivot_id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `room_id` int(10) unsigned NOT NULL,
  `msu_faculty_id` int(11) NOT NULL,
  `is_deleted` int(11) NOT NULL DEFAULT 0,
  PRIMARY KEY (`room_unit_pivot_id`),
  KEY `room_unit_pivot_fk_1_idx` (`room_id`),
  KEY `room_unit_pivot_fk_2_idx` (`msu_faculty_id`),
  CONSTRAINT `room_unit_pivot_fk_1` FOREIGN KEY (`room_id`) REFERENCES `room` (`room_id`),
  CONSTRAINT `room_unit_pivot_fk_2` FOREIGN KEY (`msu_faculty_id`) REFERENCES `msu_faculty` (`msu_faculty_id`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8 COLLATE=utf8_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `room_unit_pivot`
--

LOCK TABLES `room_unit_pivot` WRITE;
/*!40000 ALTER TABLE `room_unit_pivot` DISABLE KEYS */;
/*!40000 ALTER TABLE `room_unit_pivot` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `sector`
--

DROP TABLE IF EXISTS `sector`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `sector` (
  `sector_id` int(10) unsigned NOT NULL AUTO_INCREMENT COMMENT 'Сектор',
  `building_id` int(10) unsigned NOT NULL COMMENT 'Здание',
  `name` varchar(255) NOT NULL COMMENT 'Название',
  `is_deleted` tinyint(1) NOT NULL DEFAULT 0,
  PRIMARY KEY (`sector_id`),
  KEY `sector_fk_1_idx` (`building_id`),
  CONSTRAINT `sector_fk_1` FOREIGN KEY (`building_id`) REFERENCES `building` (`building_id`)
) ENGINE=InnoDB AUTO_INCREMENT=20 DEFAULT CHARSET=utf8 COLLATE=utf8_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `sector`
--

LOCK TABLES `sector` WRITE;
/*!40000 ALTER TABLE `sector` DISABLE KEYS */;
INSERT INTO `sector` VALUES (1,1,'А',0),(2,2,'А',0),(3,2,'Б',0),(4,2,'В',0),(5,2,'Г',0),(6,2,'Д',0),(7,2,'Е',0),(8,18,'А',0),(9,18,'Б',0),(10,18,'В',0),(11,18,'Г',0),(12,18,'Д',0),(13,18,'Е',0),(14,22,'А',0),(15,22,'Б',0),(16,19,'стационар',0),(17,19,'клинико-диагностический центр',0),(18,7,'основной',0),(19,7,'ВШБ',0);
/*!40000 ALTER TABLE `sector` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `session`
--

DROP TABLE IF EXISTS `session`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `session` (
  `id` char(40) NOT NULL,
  `expire` int(11) DEFAULT NULL,
  `data` longblob DEFAULT NULL,
  `user_id` int(11) DEFAULT NULL,
  `updated_at` int(11) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `user_id_12_idx` (`user_id`),
  CONSTRAINT `user_id_12` FOREIGN KEY (`user_id`) REFERENCES `user` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8 COLLATE=utf8_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `session`
--

LOCK TABLES `session` WRITE;
/*!40000 ALTER TABLE `session` DISABLE KEYS */;
/*!40000 ALTER TABLE `session` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `subdivision_type`
--

DROP TABLE IF EXISTS `subdivision_type`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `subdivision_type` (
  `subdivision_type_id` int(11) NOT NULL,
  `name` varchar(255) NOT NULL,
  `guid` varchar(36) DEFAULT NULL,
  PRIMARY KEY (`subdivision_type_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8 COLLATE=utf8_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `subdivision_type`
--

LOCK TABLES `subdivision_type` WRITE;
/*!40000 ALTER TABLE `subdivision_type` DISABLE KEYS */;
INSERT INTO `subdivision_type` VALUES (1,'База','800fe107-9f75-41eb-ad52-e4f27e490300'),(2,'Библиотека','93be1e8b-59ed-4c06-8589-1cd799704083'),(3,'Бухгалтерия','d81e7fa4-73df-4bda-8480-7e1f02771396'),(4,'Высшая школа','092bfdc8-31ff-11e1-a9eb-000255dc4467'),(5,'Группа','93f3f639-a707-4dea-b7e1-6a28051d377a'),(6,'Детский сад','9dfdbd35-929a-4145-9424-80a295b53955'),(7,'Дирекция','577e9e66-1cc6-11e1-86fc-000255dc4467'),(8,'Довузовское образование','2e2fc0cc-90f7-11ea-bc94-005056b934cc'),(9,'Институт','fe6d65b8-6950-40d1-bddc-9bc15bfade1b'),(10,'Кабинет','621912a7-40d9-4cd9-a959-4caf52fce5bc'),(11,'Кафедра','7843bac2-1093-42b9-a3ff-698c19901763'),(12,'Комплекс','8dd185d9-63f0-4d4e-a8c4-4a7dae2a0ff9'),(13,'Курсы','a62eb3d9-9439-4fd9-9df6-e3b5305f9e07'),(14,'Лаборатория','24f1d801-6fa2-46ad-8e88-e7639bfa5f86'),(15,'Музей','d5c008d4-7897-49a7-b8fc-4af7cb4e939b'),(16,'Общежитие','9f5d7201-4a8d-4a6d-8356-f4a4c531a16d'),(17,'Объединение','246a1dda-2ec8-4643-adc4-334aa0bcb199'),(18,'Отдел','143a1718-6079-4b28-9cdc-5074fb43a899'),(19,'Отделение','f1fa2481-2d07-4f54-83ee-24ac99a61123'),(20,'Охрана','8ada3b7a-73dc-4dac-a55c-0bd974bce083'),(21,'Представительство','c033e412-82d7-11e1-8fa6-000255dc4467'),(22,'Редакция','94b10387-9ecd-4688-aa1f-b93bcf181210'),(23,'Руководство','8f372903-eec1-4726-aad9-d2e49eb1ba82'),(24,'Руководство МГУ','2948e84d-950e-44d2-a373-f327b27ba060'),(25,'Санаторий-профилакторий','a799c2c2-e0fd-11db-91d8-505054503030'),(26,'Сектор','f9b120c8-66ff-4f4e-a9c9-91e5e3f1e81a'),(27,'Служба','3111d144-12f0-48e8-881f-d7fe121f4ea5'),(28,'СУНЦ МГУ','41bfa186-6390-11e1-97fb-000255dc4467'),(29,'Университетская гимназия','64ee9554-f645-11e9-c58e-005056b934cc'),(30,'Управление','391a18c7-5124-47ef-89e1-1adf3ab4b683'),(31,'Участок','c96bcda1-5c87-418d-babf-44935f6d3bfb'),(32,'Факультет','de31a6ff-e0e5-446e-8659-d7a194876835'),(33,'Филиал','bf484032-68cd-4500-9d01-953c52e79e32'),(34,'Центр','d8b4a108-f198-49fe-a071-3fbce8ab0c6f');
/*!40000 ALTER TABLE `subdivision_type` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `timezone`
--

DROP TABLE IF EXISTS `timezone`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `timezone` (
  `timezone_id` int(11) NOT NULL COMMENT 'Временная зона',
  `name` varchar(50) NOT NULL COMMENT 'Название',
  `offset` varchar(9) NOT NULL COMMENT 'Смещение',
  `name_ru` varchar(50) DEFAULT NULL COMMENT 'Неформальное название на русском',
  PRIMARY KEY (`timezone_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8 COLLATE=utf8_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `timezone`
--

LOCK TABLES `timezone` WRITE;
/*!40000 ALTER TABLE `timezone` DISABLE KEYS */;
INSERT INTO `timezone` VALUES (1,'Pacific/Midway','GMT-11:00',''),(2,'US/Samoa','GMT-11:00',''),(3,'US/Hawaii','GMT-10:00',''),(4,'US/Alaska','GMT-09:00',''),(5,'US/Pacific','GMT-08:00',''),(6,'America/Tijuana','GMT-08:00',''),(7,'US/Arizona','GMT-07:00',''),(8,'US/Mountain','GMT-07:00',''),(9,'America/Chihuahua','GMT-07:00',''),(10,'America/Mazatlan','GMT-07:00',''),(11,'America/Mexico_City','GMT-06:00',''),(12,'America/Monterrey','GMT-06:00',''),(13,'Canada/Saskatchewan','GMT-06:00',''),(14,'US/Central','GMT-06:00',''),(15,'US/Eastern','GMT-05:00',''),(16,'US/East-Indiana','GMT-05:00',''),(17,'America/Bogota','GMT-05:00',''),(18,'America/Lima','GMT-05:00',''),(19,'America/Caracas','GMT-04:30',''),(20,'Canada/Atlantic','GMT-04:00',''),(21,'America/La_Paz','GMT-04:00',''),(22,'America/Santiago','GMT-04:00',''),(23,'Canada/Newfoundland','GMT-03:30',''),(24,'America/Buenos_Aires','GMT-03:00',''),(25,'Greenland','GMT-03:00',''),(26,'Atlantic/Stanley','GMT-02:00',''),(27,'Atlantic/Azores','GMT-01:00',''),(28,'Atlantic/Cape_Verde','GMT-01:00',''),(29,'Africa/Casablanca','GMT',''),(30,'Europe/Dublin','GMT',''),(31,'Europe/Lisbon','GMT',''),(32,'Europe/London','GMT',''),(33,'Africa/Monrovia','GMT',''),(34,'Europe/Amsterdam','GMT+01:00',''),(35,'Europe/Belgrade','GMT+01:00',''),(36,'Europe/Berlin','GMT+01:00',''),(37,'Europe/Bratislava','GMT+01:00',''),(38,'Europe/Brussels','GMT+01:00',''),(39,'Europe/Budapest','GMT+01:00',''),(40,'Europe/Copenhagen','GMT+01:00',''),(41,'Europe/Ljubljana','GMT+01:00',''),(42,'Europe/Madrid','GMT+01:00',''),(43,'Europe/Paris','GMT+01:00',''),(44,'Europe/Prague','GMT+01:00',''),(45,'Europe/Rome','GMT+01:00',''),(46,'Europe/Sarajevo','GMT+01:00',''),(47,'Europe/Skopje','GMT+01:00',''),(48,'Europe/Stockholm','GMT+01:00',''),(49,'Europe/Vienna','GMT+01:00',''),(50,'Europe/Warsaw','GMT+01:00',''),(51,'Europe/Zagreb','GMT+01:00',''),(52,'Europe/Athens','GMT+02:00',''),(53,'Europe/Bucharest','GMT+02:00',''),(54,'Africa/Cairo','GMT+02:00',''),(55,'Africa/Harare','GMT+02:00',''),(56,'Europe/Helsinki','GMT+02:00',''),(57,'Europe/Istanbul','GMT+02:00',''),(58,'Asia/Jerusalem','GMT+02:00',''),(59,'Europe/Kiev','GMT+02:00',''),(60,'Europe/Minsk','GMT+02:00',''),(61,'Europe/Riga','GMT+02:00',''),(62,'Europe/Sofia','GMT+02:00',''),(63,'Europe/Tallinn','GMT+02:00',''),(64,'Europe/Vilnius','GMT+02:00',''),(65,'Asia/Baghdad','GMT+03:00',''),(66,'Asia/Kuwait','GMT+03:00',''),(67,'Africa/Nairobi','GMT+03:00',''),(68,'Asia/Riyadh','GMT+03:00',''),(69,'Europe/Moscow','GMT+03:00','Европа/Москва'),(70,'Asia/Tehran','GMT+03:30',''),(71,'Asia/Baku','GMT+04:00',''),(72,'Europe/Volgograd','GMT+04:00',''),(73,'Asia/Muscat','GMT+04:00',''),(74,'Asia/Tbilisi','GMT+04:00',''),(75,'Asia/Yerevan','GMT+04:00',''),(76,'Asia/Kabul','GMT+04:30',''),(77,'Asia/Karachi','GMT+05:00',''),(78,'Asia/Tashkent','GMT+05:00',''),(79,'Asia/Kolkata','GMT+05:30',''),(80,'Asia/Kathmandu','GMT+05:45',''),(81,'Asia/Yekaterinburg','GMT+06:00',''),(82,'Asia/Almaty','GMT+06:00',''),(83,'Asia/Dhaka','GMT+06:00',''),(84,'Asia/Novosibirsk','GMT+07:00',''),(85,'Asia/Bangkok','GMT+07:00',''),(86,'Asia/Jakarta','GMT+07:00',''),(87,'Asia/Krasnoyarsk','GMT+08:00',''),(88,'Asia/Chongqing','GMT+08:00',''),(89,'Asia/Hong_Kong','GMT+08:00',''),(90,'Asia/Kuala_Lumpur','GMT+08:00',''),(91,'Australia/Perth','GMT+08:00',''),(92,'Asia/Singapore','GMT+08:00',''),(93,'Asia/Taipei','GMT+08:00',''),(94,'Asia/Ulaanbaatar','GMT+08:00',''),(95,'Asia/Urumqi','GMT+08:00',''),(96,'Asia/Irkutsk','GMT+09:00',''),(97,'Asia/Seoul','GMT+09:00',''),(98,'Asia/Tokyo','GMT+09:00',''),(99,'Australia/Adelaide','GMT+09:30',''),(100,'Australia/Darwin','GMT+09:30',''),(101,'Asia/Yakutsk','GMT+10:00',''),(102,'Australia/Brisbane','GMT+10:00',''),(103,'Australia/Canberra','GMT+10:00',''),(104,'Pacific/Guam','GMT+10:00',''),(105,'Australia/Hobart','GMT+10:00',''),(106,'Australia/Melbourne','GMT+10:00',''),(107,'Pacific/Port_Moresby','GMT+10:00',''),(108,'Australia/Sydney','GMT+10:00',''),(109,'Asia/Vladivostok','GMT+11:00',''),(110,'Asia/Magadan','GMT+12:00',''),(111,'Pacific/Auckland','GMT+12:00',''),(112,'Pacific/Fiji','GMT+12:00','');
/*!40000 ALTER TABLE `timezone` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `user`
--

DROP TABLE IF EXISTS `user`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `user` (
  `id` int(11) NOT NULL AUTO_INCREMENT COMMENT 'Код пользователя',
  `username` varchar(255) NOT NULL COMMENT 'Логин',
  `auth_key` varchar(32) NOT NULL,
  `password_hash` varchar(255) NOT NULL COMMENT 'Пароль',
  `password_temp` varchar(255) DEFAULT NULL,
  `password_reset_token` varchar(255) DEFAULT NULL,
  `email` varchar(255) NOT NULL,
  `status` smallint(6) NOT NULL DEFAULT 10,
  `created_at` int(11) NOT NULL,
  `updated_at` int(11) NOT NULL,
  `table_of_a_type_id` int(10) unsigned DEFAULT NULL,
  `user_type_id` int(11) DEFAULT NULL,
  `phone` varchar(40) DEFAULT NULL,
  `has_logged_at_least_once` tinyint(1) DEFAULT 0,
  `is_agreement_accepted` tinyint(1) NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  KEY `email` (`email`),
  KEY `user_table_idx` (`table_of_a_type_id`,`user_type_id`),
  KEY `user_type_id_1_idx` (`user_type_id`),
  CONSTRAINT `user_type_id_1` FOREIGN KEY (`user_type_id`) REFERENCES `user_type` (`user_type_id`)
) ENGINE=InnoDB AUTO_INCREMENT=9 DEFAULT CHARSET=utf8 COLLATE=utf8_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `user`
--

LOCK TABLES `user` WRITE;
/*!40000 ALTER TABLE `user` DISABLE KEYS */;
INSERT INTO `user` VALUES (1,'god','p_tBhvFRv92sMx3xI2-HVHoapBrH04tE','$2y$13$KdyRE5f8zm2fFPP3e0DXP.MvdTYwrqhLdwdqvPCzocWTCe.e2XpZW','',NULL,'god@lk.local',10,1426973373,1723292522,NULL,5,NULL,1,0);
/*!40000 ALTER TABLE `user` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `user_type`
--

DROP TABLE IF EXISTS `user_type`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `user_type` (
  `user_type_id` int(11) NOT NULL,
  `name` varchar(255) NOT NULL,
  PRIMARY KEY (`user_type_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8 COLLATE=utf8_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `user_type`
--

LOCK TABLES `user_type` WRITE;
/*!40000 ALTER TABLE `user_type` DISABLE KEYS */;
INSERT INTO `user_type` VALUES (1,'студент'),(2,'преподаватель'),(3,'факультет'),(4,'УАПиОУП'),(5,'бог'),(7,'аспирант\n');
/*!40000 ALTER TABLE `user_type` ENABLE KEYS */;
UNLOCK TABLES;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2025-06-25 19:14:19
