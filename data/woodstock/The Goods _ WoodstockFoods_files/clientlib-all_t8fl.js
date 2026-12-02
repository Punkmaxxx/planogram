/*
	By Osvaldas Valutis, www.osvaldas.info
	Available for use under the MIT License
*/



;(function( $, window, document, undefined )
{
	$.fn.doubleTapToGo = function( params )
	{
		if( !( 'ontouchstart' in window ) &&
			!navigator.msMaxTouchPoints &&
			!navigator.userAgent.toLowerCase().match( /windows phone os 7/i ) ) return false;

		this.each( function()
		{
			var curItem = false;

			$( this ).on( 'click', function( e )
			{
				var item = $( this );
				if( item[ 0 ] != curItem[ 0 ] )
				{
					e.preventDefault();
					curItem = item;
				}
			});

			$( document ).on( 'click touchstart MSPointerDown', function( e )
			{
				var resetItem = true,
					parents	  = $( e.target ).parents();

				for( var i = 0; i < parents.length; i++ )
					if( parents[ i ] == curItem[ 0 ] )
						resetItem = false;

				if( resetItem )
					curItem = false;
			});
		});
		return this;
	};
})( jQuery, window, document );
/*********************************************************************************************************************************************************************
**********************************************************************************************************************************************************************
*
*QAS Best Practices AJAX Sample Code
*Release v5.1
*Date: 2/7/2011
*
**********************************************************************************************************************************************************************
*
*Tested with:
* Proweb:
*   v6.45
* Browsers:
*   Firefox v3.6
*   Chrome v6.0
*   Safari v4.0
*   Opera v10.62
*   IE v6, v7, v8
*
**********************************************************************************************************************************************************************
*
*This code is written to be used in conjunction with QAS Pro Web and the provided Common Classes along with a language specific qas_proxy file. It is dependent
*on both jQuery and jQueryUI.
*
*This code processes all addresses on a web page through the proweb engine and requests interaction from an end-user when appropriate. All cleansed
*addresses are then returned to the proper form. All unique addresses will be processed exactly once, if there are two addresses with the same input ignoring case
*and after extraneous spaces have been stripped they will be considered the same and processed only once. If any user interaction is needed, it will be requested
*only once and used for both addresses.
*
*
*All settings are created at the top of the code and can be changed to properly integrate into a website. QAS_Verify() is the function that should be called by
*a website in order to initiate address verificaton. The Classes are as follows:
*
*Main
* Instantiates all objects
* Loops through addresses
* Calls function to return all results
* Calls pre and post validation functions
*
*Address
* Retrieves and stores addresses
* Determines unique addresses
* Builds search strings
* Stores cleaned addresses
* Returns addresses to web page
*
*Clean
* Used to clean a single address by making an AJAX call to qas_proxy
* Cleans/Refines/Formats addresses
* Stores verifylevel/cleansed result/picklist
*
*Business
* All business logic is handled here
* Controls interaction
*
*Interface
* creates div tags
* populates tags with appropriate messages
* displays pop up
* accepts user interaction
*
**********************************************************************************************************************************************************************
*
*Programmer: Jonathan Reimels
*Date: 10/5/2010
*
**********************************************************************************************************************************************************************
*Please log any internal changes to the code here with the following format(Programmer, Date, Reason for change, Change made)
*
*UPDATES:
*
*Programmer:  Zulfiqar Ahmad
*Date: 12/15/10
*Reason: Renaming/Reorganization for clarity and consistency with prior versions of BP
*Change: Alphabetized countries in stripPostCode switch statement.   JS updated to match proxy name changes: dpv->dpvstatus; matchtype->verifylevel; isfull->fulladdress
*
*Programmer:  Jonathan Reimels
*Date: 12/15/10
*Reason: Messaging added for when secondary info inputed on prompt is out of range, as per older versions of BP
*Change:  Additions to lines 156, 164, 979-986, 994-1001
**********************************************************************************************************************************************************************
*********************************************************************************************************************************************************************/


/*********************************************************************************************************************************************************************
*
*Settings
*
*Set all variables here to properly integrate into website
*
*********************************************************************************************************************************************************************/

//location of the qas_proxy file - path needs to either be fixed or relative to the web page the js is loaded on
var PROXY_PATH = "/services/qas/verify";

//the proweb configuration to use
//var QAS_LAYOUT = "Database layout";
// The "Customer layout2" layout returns the apt/suite on a separate line
// The "Customer layout" layout returns the apt/suite appended to the end of the address
var QAS_LAYOUT = "Customer layout2";

//This is an array of string arrays, the id's for each set of address fields (excluding country fields) should be listed in an individual string array. These should
//be listed to match with the proweb config. For each cleaned result, the first item (ie Address Line 1) in the config will go into the first field in the string array
var ADDRESS_FIELD_IDS = [
          ["address1","city","state","zip"]
          //,["billadd1","billadd2","billadd3","billcity","billstate","billzip"]
          //,["altadd1","altadd2","altadd3","altcity","altstate","altzip"]
        ];

//country field id's, these should be listed in the same order as the string arrays in ADDRESS_FIELD_IDS. In other words the first country field ID should be part of the same
//address as is in the first string array in ADDRESS_FIELD_IDS. If a layout doesn't have a country field, then enter false in for the appropriate address within the string.

//var COUNTRY_FIELD_IDS = ["country", "billcountry", "altcountry"];
var COUNTRY_FIELD_IDS = [];

//all addresses from these countries will be attempted to be cleaned by proweb, if an address from a different country is entered it will not be cleaned
var DATA_SETS = ["USA", "CAN", "GBR"];

//dataset to use if the countryField is empty
var DEFAULT_DATA = "USA";

//map country name to QAS country code (not cap-sensitive)
var COUNTRY_MAP = [
          ['US', 'USA'],
          ['U.S.', 'USA'],
          ['U.S.A.', 'USA'],
          ['United States', 'USA'],
          ['United States of America', 'USA'],
          ['Canada', 'CAN'],
          ['CA', 'CAN']
        ];


//This is only for Canadian addresses.
//The proweb configuration should be setup to include LVR and Building name as one of the last lines in order to properly handle CAN apartments.
//This variable should be set to the line number within the config that contains these fields.
var LVR = 8;

//prompt user for information to correct address when needed
var NO_INTERACTION = false;

//display any errors encountered in an alert, should only be used for debugging
var DISPLAY_ERRORS = false;

//ajax timeout
var TIMEOUT = 30000;

//number of lines to display to user in an interaction required address, this will prevent, additional data, such as dpv indicator, or lat/long from being displayed to user
var DISPLAY_LINES = 4;

//This is the text displayed to the enduser when interaction is required, here you can change all of the text displayed.
var QAS_PROMPTS = {
          "InteractionRequired":
          {
            "header": "We've made some changes to your address based on recommendations from the U.S. Postal Service. Please verify that the address below is correct.",
            "prompt": "We suggest",
            "button": "Use this address"
          },
          "PremisesPartial":
          {
            "header": "It looks like your apartment/suite number is missing or invalid. Please enter it below.",
            "prompt": "Apt/Suite",
            "button": "Continue",
            "showPicklist": "Show all potential matches",
            "invalidRange": "The value you've entered is outside the range of valid apartment/suite numbers for this address. Please try again."
          },
          "StreetPartial":
          {
            "header": "It looks like your house/building number is missing or invalid. Please enter it below.",
            "prompt": "House/Building Number",
            "button": "Continue",
            "showPicklist": "Show all potential matches",
            "invalidRange": "The value you've entered is outside the range of valid house/building numbers for your street. Please try again."
          },
          "DPVPartial":
          {
            "header": "It looks like your house/building number is missing or invalid. Please enter it below.",
            "prompt": "House/Building Number",
            "button": "Continue"
          },
          "AptAppend":
          {
            "header": "It looks like your house/building number is missing or invalid. Please enter it below.",
            "prompt": "House/Building Number",
            "button": "Continue",
            "noApt": "No apt number"
          },
          "Multiple":
          {
            "header": "The address you've entered matches a number of valid addresses. Please select the correct address below.",
            "prompt": "We suggest"
          },
          "None":
          {
            "header": "<b>Sorry, we could not find a match for your address.</b><br />To proceed, please choose one of the options below."
          },
          "RightSide":
          {
            "prompt": "You entered",
            "edit": "Edit",
            "button": "Use this address",
            "warning": "<b>*Your address may be undeliverable</b>"
          },
          "waitMessage": "Verifying your address...",
          "title": "Verify Your Address"
        };

//the initial function to call from the webpage in order to initiate address verification, set onclick events inside this function
function QAS_Verify(completedCb)
{
  //set any onclick events and submit buttons to use pre and post validation
  //var preOnclick = function() { return validateContact(); };
  var preOnclick = null;
  var postOnclick = completedCb;
  var buttonID = "saveAndContinue";

  if (preOnclick == null)
  {
    var m = new Main(postOnclick, buttonID);
    m.process();
  }
  else if ( preOnclick() )
  {
    var m = new Main(postOnclick, buttonID);
    m.process();
  }

  return false;
}


/*********************************************************************************************************************************************************************
*
*Main Class
*
*Public Methods
* process   - instantiate Interface and Clean, perform clean and sent result to Business
* next    - store cleaned address, move on to next address
* finish    - put cleaned addresses in form, submit form
* ajaxError - handle any errors during the ajax call to proweb
*
*********************************************************************************************************************************************************************/

function Main(clickEvent, buttonID)
{

  //Private Variables
  var me = this;

  var m_click = clickEvent;
  var m_button = buttonID;

  var add = new Address(ADDRESS_FIELD_IDS, COUNTRY_FIELD_IDS, DATA_SETS);
  var strings = add.getSearchStrings();
  var countries = add.getSearchCountries();
  var orig = add.getOriginalAddresses();

  var inter;

  var clean;

  //keep track of address to be processed (the 'next' method controls this)
  var procIndex = 0;

  //process an address - part 1
  this.process = function()
  {
    //hide select boxes to handle bug with ie6, where select boxes show through the pop-up window
    $('select').css('visibility', 'hidden');

    //instantiate Interface to handle all user interaction
    inter = new Interface(me.returnEarly);

    //instantiate Clean, to process address
    clean = new Clean(strings[procIndex], countries[procIndex], PROXY_PATH, QAS_LAYOUT, me.ajaxError, TIMEOUT);

    //if string isn't false process it (false string means it is either an empty address or the country isn't specified in DATA_SETS)
    if ( strings[procIndex] )
    {
      //open the waiting widget, clean address, close waiting widget
      inter.waitOpen();
      clean.search(me.process2);
    }
    //if string is false use original address
    else
    {
      clean.result = orig[procIndex];
      me.next();
    }
  } 

  //process an address - part 2, after callback from ajax call
  this.process2 = function()
  {
    inter.waitClose();

    //instantiate a new Business object and process the cleaned result
    var business = new Business(me.next, clean, orig[procIndex], inter);

    //call appropriate business function to process address depending on whether end-user interaction is allowed
    if (NO_INTERACTION)
    {
      business.noInteraction();
    }
    else
    {
      business.processResult();
    }
  }

  //this is called in order to store an address and increment procIndex so that if another address exists it will be cleaned
  this.next = function()
  {
    //add match type
    clean.result.push(clean.verifylevel);

    //store cleaned address
    add.storeCleanedAddress(clean.result);

    //increase procIndex to point to the next address
    procIndex++;

    //if another address exists, process it, otherwise move to end
    if (procIndex < strings.length)
    {
      me.process();
    }
    else
    {
      me.finish();
    }
  }

  //returns cleaned addresses to webpage, calls submit functions if any exist
  this.finish = function()
  {
    //unhide select boxes to handle bug with ie6, where select boxes show through the pop-up window
    $('select').css('visibility', '');

    //return cleaned addresses
    add.returnCleanAddresses();

    //if an onclick event exists, call it
    if ( m_click != null)
    {
      m_click();
    }

    //if a submit button exists, click it
    if (m_button != "")
    {
      $('#' + m_button).attr('onclick', '');
      $('#' + m_button).parents('form').attr('onsubmit', '').submit();
    }
  }

  //used for clicks on the edit button to return any addresses already cleaned
  this.returnEarly = function()
  {
    //unhide select boxes to handle bug with ie6, where select boxes show through the pop-up window
    $('select').css('visibility', '');

    //return cleaned addresses
    add.returnCleanAddresses();
  }

  //handle all ajax errors
  this.ajaxError = function(xml, text, msg)
  {

    if(text == "timeout")
    {
      //set match type to timeout
      clean.verifylevel = "Timeout";
    }
    else
    {
      //set match type to error
      clean.verifylevel = "Error";
    }

    //close the waiting widget
    inter.waitClose();

    //if display errors is set, then display the error
    if ( DISPLAY_ERRORS )
    {
      alert(text + " - Error with AJAX call. Check to make sure pro web is running correctly.");
    }

    //set restult to the original address entered
    clean.result = orig[procIndex];

    //move onto next record
    me.next();
  }
} //End Main Class


/*********************************************************************************************************************************************************************
*
*Address Class
*
*Public Methods
* getSearchStrings    - returns an array of strings ready to be sent to qas, a value of false means the address should not be processed
* getSearchCountries    - returns an array of countries corresponding to the search strings
* getOriginalAddresses  - returns an array of original addresses corresponding to the search strings
* storeCleanedAddress   - stores a cleaned address
* returnCleanAddresses  - returns cleaned addresses to the webpage
*
*********************************************************************************************************************************************************************/

function Address(addressIds, countryIds, countryList)
{
  /**************************PUBLIC**************************/
  this.getSearchStrings = function()
  {
    return searchStrings;
  }

  this.getSearchCountries = function()
  {
    return searchCountries;
  }

  this.getOriginalAddresses = function()
  {
    return uniqueAddresses;
  }

  this.storeCleanedAddress = function(cleanAddress)
  {
    cleanedAddresses.push(cleanAddress);
  }

  this.returnCleanAddresses = function()
  {
    returnAddresses();
  }


  /**************************PRIVATE**************************/
  var ids = addressIds;
  var cIds = countryIds;
  var addresses = new Array();
  var uniqueAddresses = new Array();
  var uniqueTracker = new Array(ids.length);
  var searchStrings = new Array();
  var searchCountries = new Array();
  var cleanedAddresses = new Array();
  var cList = countryList;

  //retrieve address values from forms and return array
  var getAddresses = function()
  {
    //loop through forms
    for ( i = 0; i < ids.length; i++ )
    {
      //a variable to temporarily store an address form
      var tempAddress = new Array();

      //loop through fields in form
      for ( j = 0; j< ids[i].length; j++ )
      {
        //get data in address field
        var fieldValue = $('#' + ids[i][j]).val();       

        //if this field is undefined and display errors is on, display an error, otherwise this will be handled later
        if ( fieldValue == undefined )
        {
          if ( DISPLAY_ERRORS )
          {
            alert("ID '" + ids[i][j] + "' is undefined");
          }
        }
        else
        {
          //trim whitespace
          fieldValue = fieldValue.replace(/^\s+|\s+$/g,"");
        }

        //push the value into the temporary variable
        tempAddress.push( fieldValue );
      }

      //get the country from the form
      var c3 = $('#' + cIds[i]).val();

      //if the country is empty or undefined, use the default country
      if ( (c3 == "") || (c3 == undefined) )
      {
        c3 = DEFAULT_DATA;
      }

      //convert to QAS country codes
      for ( cIndex = 0; cIndex < COUNTRY_MAP.length; cIndex++ )
      {
        if ( c3.toLowerCase() == COUNTRY_MAP[cIndex][0].toString().toLowerCase() )
        {
          c3 = COUNTRY_MAP[cIndex][1].toString();
        }
      }

      //push country into the temporary variable
      tempAddress.push( c3 );

      //push temporary address into array of addresses
      addresses.push(tempAddress);
    }
  }

  //determine which forms contain unique addresses
  var getUnique = function()
  {
    var isUnique = true;
    var j = 0;

    //loop through addresses
    for ( i = 0; i < addresses.length; i++ )
    {
      //assume address is unique, point uniqueTracker to where address will be added in uniqueAddresses, and set isUnique to true
      uniqueTracker[i] = uniqueAddresses.length;
      isUnique = true;
      j = 0;

      //loop through unique addresses until the current address either matches a unique
      //address or no more unique addresses are left, in which case the address is unique
      //and is added to the unique address list - if this is the first address it will
      //be unique by default
      while ( isUnique && ( j < uniqueAddresses.length ) )
      {
        if ( addresses[i].toString().toLowerCase() == uniqueAddresses[j].toString().toLowerCase() )
        {
          isUnique = false;
          uniqueTracker[i] = j;
        }
        j++;
      }

      if (isUnique)
      {
        uniqueAddresses.push(addresses[i]);
      }
    }
  }

  //build the SearchString array from the unique addresses
  var buildSearchStrings = function()
  {
    for ( i = 0; i < uniqueAddresses.length; i++ )
    {
      searchCountries.push(uniqueAddresses[i].pop());

      if ( cleanCheck(uniqueAddresses[i], searchCountries[i]) )
      {
        searchStrings.push(uniqueAddresses[i].join("|"));
      }
      else
      {
        searchStrings.push(false);
      }
    }
  }

  //check if an address should be cleaned
  var cleanCheck = function(address, country)
  {
    var addNotEmpty = false;
    var j = 0;

    //if an address is empty or has an undefined field, then false will be returned
    while ( j < address.length )
    {
      if ( address[j] != "" )
      {
        addNotEmpty = true;
      }

      if ( address[j] == undefined )
      {
        return false;
      }
      j++;
    }

    //if the country is not in the list, return false
    if (addNotEmpty)
    {
      for ( k = 0; k < cList.length; k++ )
      {
        if ( country == cList[k] )
        {
          return true;
        }
      }
    }
    return false;
  }

  //return cleansed address
  var returnAddresses = function()
  {
    for ( i = 0; i < ids.length; i++ )
    {
      //if edit is clicked, not all addresses will have been validated, only update validated addresses in this case
      if (cleanedAddresses[uniqueTracker[i]] != undefined)
      {
        for ( j = 0; j < ids[i].length; j++ )
        {
          $('#' + ids[i][j]).val(cleanedAddresses[uniqueTracker[i]][j]);
        }
      }
    }
  }

  //constructor
  getAddresses();
  getUnique();
  buildSearchStrings();

} //end Address Class


/*********************************************************************************************************************************************************************
*
*Clean Class
*
*Public Properties
* result    - cleaned result from proweb, either a picklist, or a cleaned address
* verifylevel - match type from the cleaning process
* dpv     - dpv information
* country   - country of cleaned address
*
*Public Methods
* search          - main search, to be used to process an address
* searchPremisesPartial - reprocesses a premises partial address
* searchStreetPartial   - reprocesses a street partial address
* searchDPVPartial    - reprocesses an address that failed dpv
* formatAddress     - get a formatted address
* refineAddress     - refine on a picklist
*
*********************************************************************************************************************************************************************/

function Clean(searchString, country_3, proxyPath, layout, ajaxErr, ajaxTimeout)
{

  var me = this;
  var m_ajaxErr = ajaxErr;
  var m_ajaxTimeout = ajaxTimeout;
  var premClean = false;
  var strClean = false;
  var partialAddress = "";
  var m_callback;

  /**************************PUBLIC**************************/

  this.result = new Array();
  this.verifylevel = "";
  this.dpv = "";

  this.country = country_3;

  this.search = function(callback)
  {
    m_callback = callback;
    doSearch(origSearchString, me.country);
  }

  this.searchPremisesPartial = function(aptNo, callback)
  {
    m_callback = callback;

    premClean = true;
    //strip the +4 from a partial address and append the apt to the end of the first line
    var noPost = stripPostCode(partialAddress);
    var aptAddress = noPost.replace(/,/, " # " + aptNo + ",");

    //process address
    doSearch(aptAddress, me.country);
  }

  this.searchStreetPartial = function(buildingNo, callback)
  {
    m_callback = callback;

    strClean = true;
    //strip the +4 from a partial address and append the building number to the start of the first line
    var noPost = stripPostCode(partialAddress);
    var buildAddress = buildingNo + " " + noPost;

    //process address
    doSearch(buildAddress, me.country);
  }

  this.searchDPVPartial = function(buildingNo, callback)
  {
    m_callback = callback;

    //replace old building number with new building number to original address
    var wholeAddress = me.result.join("|");
    wholeAddress = wholeAddress.replace(/\|?\d+\w*\s/, "|" + buildingNo + " ");

    //process address
    doSearch(wholeAddress, me.country);
  }

  this.formatAddress = function(moniker, callback)
  {
    m_callback = callback;

    //format on the moniker
    doFormat(moniker);
  }

  this.refineAddress = function(moniker, callback)
  {
    m_callback = callback;
    //refine on the moniker
    doRefine(moniker);
  }

  /**************************PRIVATE**************************/

  var origSearchString = searchString;
  var cleansedResult = new Array();

  //build up ajax parameters for verification search, and call ajax search
  var doSearch = function(address, c3)
  {
    var ajaxParams =
    {
      "action": "search",
      "addlayout": layout,
      "country": c3,
      "searchstring": address
    };

    //pass in valid err param
    ajaxCall(ajaxParams);
  }

  //build up ajax parameters for format, and call ajax
  var doFormat = function(moniker)
  {
    var ajaxParams =
    {
      "action": "GetFormattedAddress",
      "addlayout": layout,
      "moniker": moniker
    };

    //pass in valid err param
    ajaxCall(ajaxParams);
  }

  //build up ajax parameters for refine, and call ajax
  var doRefine = function(moniker)
  {
    var ajaxParams =
    {
      "action": "refine",
      "addlayout": layout,
      "moniker": moniker,
      "refinetext": ""
    };

    ajaxCall(ajaxParams);
  }

  //send ajax request to proweb
  var ajaxCall = function(parameters)
  { 
    $.ajax({
      type: "GET",
      url: proxyPath,
      async: true,
      data: parameters,
      dataType: "xml",
      success: saveResult,
      timeout: m_ajaxTimeout,
      error: m_ajaxErr
    });
  }

  //process result from ajax call
  var saveResult = function(xml)
  {
    //get verifylevel and dpv status
    me.verifylevel = $(xml).find("verifylevel").text();
    me.dpv = $(xml).find("dpvstatus").text();

    //if a premisesPartial is searched on and a premisesPartial is returned,
    //keep old result, so as not to retain the incorectly entered premise info
    if( premClean && (me.verifylevel == "PremisesPartial") )
    {
      premClean = false;
    }
    else if( strClean && (me.verifylevel == "StreetPartial") )
    {
      strClean = false;
    }
    else
    {
      //re-initialize this.result
      me.result = new Array();

      premClean = false;
      strClean = false;

      //save each line of the address if result is 'Verified' or 'InteractionRequired'
      if ( (me.verifylevel == "Verified") || (me.verifylevel == "InteractionRequired") )
      {
        $(xml).find("line").each(saveAddress);
      }
      //otherwise save each picklist item
      else
      {
        fullMoniker = $(xml).find("fullmoniker").text();
        $(xml).find("picklistitem").each(savePickList);

        if ( (me.verifylevel == "PremisesPartial") || (me.verifylevel == "StreetPartial") )
        {
          partialAddress = getPartialAddress();
          if (partialAddress == null)
          {
            me.verifylevel = "Multiple";
          }
        }
      }
    }
    m_callback();
  }

  //append each line from the returned xml to result
  var saveAddress = function()
  {
    me.result.push( $(this).text() );
  }

  //build array of picklist items from the returned xml
  var savePickList = function()
  {
    ////try-catch here

    var partialText = $(this).find("partialtext").text();
    var addressText = $(this).find("addresstext").text();
    var postCode = $(this).find("postcode").text();
    var moniker = $(this).find("moniker").text();
    var fulladdress = $(this).find("fulladdress").text();

    me.result.push(
      {
        "partialText": partialText,
        "addressText": addressText,
        "postCode": postCode,
        "moniker": moniker,
        "fulladdress": fulladdress
      }
    );
  }

  //get a partial address within a picklist that is not a full address
  //this is used to append building or apt info, and research on the resulting address
  var getPartialAddress = function()
  {
    for (i=0;i < me.result.length;i++)
    {
      if ( me.result[i].fulladdress.toString().toLowerCase() == "false" )
      {
        return me.result[i].partialText;
      }
    }
    return null;
  }

  //strip postcodes from strings based on country
  //used to strip the postcode out of premises and street
  //partial addresses prior to address being re-submitted
  var stripPostCode = function(str)
  {
    switch(me.country)
    {
      case "AUS":
        str = str.replace(/\d{4}$/, "");
        break;
      case "DEU":
        str = str.replace(/\d{5}-\d{5}$/, "");
        break;
      case "DNK":
        str = str.replace(/\s\d{4}\s/, " ");
        break;
      case "FRA":
        str = str.replace(/\s\d{5}\s/, " ");
        break;
      case "GBR":
        str = str.replace(/\w{1,2}\d{1,2}\w?\s\d\w{2}$/, "");
        break;
      case "LUX":
        str = str.replace(/\s\d{4}\s/, "" );
        break;
      case "NLD":
        str = str.replace(/\s\d{4}\s\w{2}\s/, " ");
        break;
      case "NZL":
        str = str.replace(/\d{4}$/, "");
        break;
      case "SGP":
        str = str.replace(/\d{6}$/, "");
        break;
      case "USA":
        str = str.replace(/-\d{4}$/, "");
        break;
    }

    return str;
  }

} //end Clean Class


/*********************************************************************************************************************************************************************
*
*Business Class
*
*The public methods of this class are used to process a cleansed address, prompt for interaction if necessary, handle interaction, pass address back to main
*
*********************************************************************************************************************************************************************/

function Business(callback, clean, orig, inter)
{
  var me = this;

  var m_callback = callback;
  var m_clean = clean;
  var m_orig = orig;
  var m_inter = inter;

  //used for double street partials and double premise partials
  var previousMatch = "";
  var previousCleanResult;

  var count = 0;

  //handle addresses with no end-user interaction
  this.noInteraction = function()
  {
    if ( (m_clean.verifylevel == "Verified") || (m_clean.verifylevel == "InteractionRequired") )
    {
      m_callback();
    }
    else
    {
      me.useOriginal();
    }
  }

  this.processResult = function()
  {
    count++;

    //handle address based on verifylevel
    switch(m_clean.verifylevel)
    {
      case "Verified":
        //if address is USA, then check DPV status
        if ( m_clean.country == "USA")
        {
          //if dpv is not confirmed, prompt for Building Number
          if (clean.dpv == "DPVNotConfirmed")
          {
            m_inter.setDPVPartial(m_orig, QAS_PROMPTS.DPVPartial, me.refineDPV, me.useOriginal);
            m_inter.display();
          }
          //if dpv is missing secondary, treat address as an Interactino Required
          else if ( clean.dpv == "DPVConfirmedMissingSec")
          {
            m_inter.setInterReq(m_clean.result, m_orig, QAS_PROMPTS.InteractionRequired, me.acceptInter, me.useOriginal);
            m_inter.display();
          }
          //otherwise, dpv was passed or not set. Accept the address
          else
          {
            m_callback();
          }
        }
        //if address is Canadian, check to see if there should be an apartment
        else if (m_clean.country == "CAN")
        {
          //if there should be an apt and the address currently doesn't have one, prompt for an apt
          if ( !aptCheck(LVR - 1) )
          {
            m_inter.setAptAppend(m_orig, QAS_PROMPTS.AptAppend, me.appendApt, m_callback, me.useOriginal);
            m_inter.display();
          }
          //otherwise, apartment was already entered, or address doesn't need an apt
          else
          {
            m_callback();
          }
        }
        //all other countries, accept verified address
        else
        {
          m_callback();
        }
        break;

      case "InteractionRequired":

        //if there should be an apt and the address currently doesn't have one, prompt for an apt
        if ( (m_clean.country == "CAN") && (!aptCheck(LVR - 1)) )
        {
          m_inter.setAptAppend(m_orig, QAS_PROMPTS.AptAppend, me.appendApt, m_callback, me.useOriginal);
          m_inter.display();
        }
        //if interaction has already happened and resulting address is an interaction required, accept the address without further interaction
        else if(count > 1)
        {
          m_callback();
        }
        //otherwise display interaction required dialog
        else
        {
          m_inter.setInterReq(m_clean.result, m_orig, QAS_PROMPTS.InteractionRequired, me.acceptInter, me.useOriginal);
          m_inter.display();
        }
        break;

      case "PremisesPartial":

        //display premises partial dialog
        m_inter.setPartial(m_clean.result, m_orig, QAS_PROMPTS.PremisesPartial, me.refineApt, me.acceptMoniker, me.useOriginal);
        m_inter.display();

        //if previous address was a PremisesPartial, inform user that invalid range was entered
        if (previousMatch == "PremisesPartial")
        {
          alert(QAS_PROMPTS.PremisesPartial.invalidRange);
        }

        //set previous match type
        previousMatch = "PremisesPartial";
        break;

      case "StreetPartial":

        //display street partial dialog
        m_inter.setPartial(m_clean.result, m_orig, QAS_PROMPTS.StreetPartial, me.refineBuild, me.acceptMoniker, me.useOriginal);
        m_inter.display();

        //if previous address was a StreetPartial, inform user that invalid range was entered
        if (previousMatch == "StreetPartial")
        {
          alert(QAS_PROMPTS.StreetPartial.invalidRange);
        }

        //set previous match type
        previousMatch = "StreetPartial";
        break;

      case "Multiple":
        //display multiple dialog
        m_inter.setMultiple(m_clean.result, m_orig, QAS_PROMPTS.Multiple, me.acceptMoniker, me.refineMult, me.useOriginal);
        m_inter.display();
        break;

      case "None":
        //display none dialog
        m_inter.setNone(m_orig, QAS_PROMPTS.None, me.useOriginal);
        m_inter.display();
        break;
    }
  }

  this.acceptInter = function()
  {
    //accept interaction address
    m_callback();
  }

  this.acceptMoniker = function(moniker)
  {
    //get formatted address associated with moniker and accept it
    m_clean.formatAddress(moniker, m_callback);
  }

  this.refineApt = function()
  {
    //clean a premisespartial address and process it
    var aptNo = $('#QAS_RefineText').val();
    m_clean.searchPremisesPartial(aptNo, me.processResult);
  }

  this.refineBuild = function()
  {
    //clean a streetpartial address and process it
    var buildNo = $('#QAS_RefineText').val();
    m_clean.searchStreetPartial(buildNo, me.processResult);
  }

  this.refineDPV = function()
  {
    //clean an address that failed dpv and process it
    var buildNo = $('#QAS_RefineText').val();
    m_clean.searchDPVPartial(buildNo, me.processResult);
  }

  this.appendApt = function()
  {
    //append apt to address and accept it
    var aptNo = $('#QAS_RefineText').val();

    var aptIndex = 0;
    var aptLine = false;

    //find address line one and add apt to it
    while( (!aptLine) && (aptIndex < m_clean.result.length) )
    {
      if (m_clean.result[aptIndex].search(/^\d+\s/) != -1 )
      {
        aptLine = true;
        m_clean.result[aptIndex] = aptNo + "-" + m_clean.result[aptIndex];
      }
      aptIndex++;
    }
    m_callback();
  }

  this.refineMult = function(moniker)
  {
    //refine on multiple address and process the result
    m_clean.refineAddress(moniker, me.processResult);
  }

  this.useOriginal = function()
  {
    //accept orignally entered address
    m_clean.result = m_orig;
    m_callback();
  }

  var aptCheck = function(lvrLine)
  {
    var isApt = "";

    //check if address should have apt
    isApt = m_clean.result[lvrLine];

    //if address should have apt, check if it already does have an apt
    if (isApt)
    {
      //search on wholeaddress as address line 1 is unknown
      var wholeAddress = m_clean.result.join("|");
      if ( wholeAddress.search(/\|?\d+\s*-\s*\d+/) != -1 )
      {
        return true;
      }
      else
      {
        return false;
      }
    }
    else
    {
      return true;
    }
  }
} //end Business Class


/*********************************************************************************************************************************************************************
*
*Interface Class
*
* Display dialog to user
*
*********************************************************************************************************************************************************************/

function Interface(editCall)
{
  //open waiting diaglog
  this.waitOpen = function()
  {
    $('#QAS_Wait').dialog('open');
    //remove close button from top right of dialog
    $('.ui-dialog-titlebar-close').css('display','none');
  }

  //close waiting dialog
  this.waitClose = function()
  {
    $('#QAS_Wait').dialog('close');
  }

  //display interaction dialog
  this.display = function()
  {
    window.scroll(0,0);

    $('#QAS_Dialog').dialog('open');

    //remove close button from top right of dialog
    $('.ui-dialog-titlebar-close').css('display','none');

    //remove the default focus from interaction required button(so that it is not highlighted as if mouse is hovering on it)
    $('#QAS_RefineBtn').blur();
    $('.QAS_Header').focus();
  }

  //set dialog to handle interaction required address
  this.setInterReq = function(cleaned, orig, message, acceptCallback, origCallback)
  {
    m_orig = orig;
    m_message = message;

    var cleanedHtml = "";

    //build right side of dialog
    buildRightSide(origCallback);

    //build cleansed address to show to end-user
    for (i=0; i < DISPLAY_LINES; i++)
    {
      cleanedHtml += "<tr><td>" + cleaned[i] + "</td></tr>";
    }

    //display proper messages
    $(".QAS_Header").html(message.header);
    $(".QAS_PromptText").html(message.prompt);
    $(".QAS_PromptData").html(
      "<br /><br />" +
      "<table>" +
        cleanedHtml +
      "</table>"
    );

    // Hide the country
    // $('.QAS_PromptData tr').last().hide();

    $(".QAS_Input").html("<input type='button' id='QAS_RefineBtn' value='" + message.button + "' />");
    $(".QAS_MultPick").html("");
    $(".QAS_ShowPick").html("");
    $(".QAS_Pick").html("");

    $(".QAS_MultPick").hide();

    //add jqueryui button
    $('#QAS_RefineBtn').button();

    //add onclick event to the button
    $('#QAS_RefineBtn').click(
      function() {
        $('#QAS_Dialog').dialog('close');
        acceptCallback();
      }
    );
  }

  //set dialog to handle premises and street partial addresses
  this.setPartial = function(pickList, orig, message, refineCallback, monikerCallback, origCallback)
  {
    m_pickList = pickList;
    m_orig = orig;
    m_message = message;

    //build picklist to display and right side of dialog
    buildPick();
    buildRightSide(origCallback);

    //display proper messages and picklist
    $(".QAS_Header").html(message.header);
    $(".QAS_PromptText").html(message.prompt);
    $(".QAS_PromptData").html("");
    $(".QAS_Input").html(
      "<input type='text' id='QAS_RefineText' />" +
      "<input type='button' id='QAS_RefineBtn' value='" + message.button + "' />"
    );
    $(".QAS_MultPick").html("");
    $(".QAS_ShowPick").html("<a href='#'>" + message.showPicklist + "</a>");
    $(".QAS_Pick").html(
      "<table>" +
        m_pickHtml  +
      "</table>"
    );

    $(".QAS_MultPick").hide();

    //add jqueryui button
    $('#QAS_RefineBtn').button();

    //add onclick event to the button
    $('#QAS_RefineBtn').click(
      function() {
        if ( $('#QAS_RefineText').val() == "")  //if no value was entered in field, display error message
        {
          alert("No value entered");
        }
        else
        {
          $('#QAS_Dialog').dialog('close');
          refineCallback();
        }
      }
    );

    //add onclick event to any full addresses in the picklist
    $('.QAS_StepIn').click(
      function() {
        $('#QAS_Dialog').dialog('close');
        var mon = $(this).attr('moniker');
        monikerCallback(mon);
      }
    );
  }

  //set dialog to handle addresses that fail dpv
  this.setDPVPartial = function(orig, message, refineCallback, origCallback)
  {
    m_orig = orig;
    m_message = message;

    //build right side of dialog
    buildRightSide(origCallback);

    //display proper messages
    $(".QAS_Header").html(message.header);
    $(".QAS_PromptText").html(message.prompt);
    $(".QAS_PromptData").html("");
    $(".QAS_Input").html(
      "<input type='text' id='QAS_RefineText' />" +
      "<input type='button' id='QAS_RefineBtn' value='" + message.button + "' />"
    );
    $(".QAS_MultPick").html("");

    $(".QAS_MultPick").hide();

    //add jqueryui button
    $('#QAS_RefineBtn').button();

    //add onclick event to the button
    $('#QAS_RefineBtn').click(
      function() {
        if ( $('#QAS_RefineText').val() == "")  //if no value was entered in field, display error message
        {
          alert("No value entered");
        }
        else
        {
          $('#QAS_Dialog').dialog('close');
          refineCallback();
        }
      }
    );
  }

  //set dialog to handle addresses missing apt info
  this.setAptAppend = function(orig, message, refineCallback, noAptCallback, origCallback)
  {
    m_orig = orig;
    m_message = message;

    //build right side of dialog
    buildRightSide(origCallback);

    //display proper messages
    $(".QAS_Header").html(message.header);
    $(".QAS_PromptText").html(message.prompt);
    $(".QAS_PromptData").html("");
    $(".QAS_Input").html(
      "<input type='text' id='QAS_RefineText' />" +
      "<input type='button' id='QAS_RefineBtn' value='" + message.button + "' />" +
      "<br />" +
      "<input type='button' id='QAS_NoApt' value='" + message.noApt + "' />"
    );
    $(".QAS_MultPick").html("");

    $(".QAS_MultPick").hide();

    //add jqueryui button
    $('#QAS_RefineBtn').button();
    $('#QAS_NoApt').button();

    //add onclick event to the button
    $('#QAS_RefineBtn').click(
      function() {
        if ( $('#QAS_RefineText').val() == "")  //if no value was entered in field, display error message
        {
          alert("No value entered");
        }
        else
        {
          $('#QAS_Dialog').dialog('close');
          refineCallback();
        }
      }
    );

    //add onclick event to button, in order to accept cleaned address as is, with no apt
    $('#QAS_NoApt').click(
      function() {
        $('#QAS_Dialog').dialog('close');
        noAptCallback();
      }
    );
  }

  //set dialog to handle multiple addresses
  this.setMultiple = function(pickList, orig, message, formatCallback, refineCallback, origCallback)
  {
    m_pickList = pickList;
    m_orig = orig;
    m_message = message;

    //build picklist to display and right side of dialog
    buildMultPick();
    buildRightSide(origCallback);

    //display proper messages and picklist
    $(".QAS_Header").html(message.header);
    $(".QAS_PromptText").html(message.prompt);
    $(".QAS_PromptData").html("");
    $(".QAS_Input").html("");
    $(".QAS_MultPick").html(
      "<table>" +
        m_pickHtml  +
      "</table>"
    );
    $(".QAS_ShowPick").html("");
    $(".QAS_Pick").html("");

    $(".QAS_MultPick").show();

    //step into any full address
    $('.QAS_StepIn').click(
      function() {
        $('#QAS_Dialog').dialog('close');
        var mon = $(this).attr('moniker');
        formatCallback(mon);
      }
    );

    //refine on non-full address
    $('.QAS_Refine').click(
      function() {
        $('#QAS_Dialog').dialog('close');
        var mon = $(this).attr('moniker');
        refineCallback(mon);
      }
    );
  }

  //set display for none verifylevel
  this.setNone = function(orig, message, origCallback)
  {
    m_orig = orig;
    m_message = message;

    buildRightSide(origCallback);

    $(".QAS_Header").html(message.header);
    $(".QAS_Prompt").remove();
    $(".QAS_Input").remove();
    $(".QAS_MultPick").html("");
    $(".QAS_ShowPick").remove();
    $(".QAS_Pick").remove();
    $('.QAS_RightDetails').addClass('noMatch');

    $(".QAS_MultPick").hide();
  }


  /**************************PRIVATE**************************/

  var m_editCall = editCall;
  var m_pickList;
  var m_orig;
  var m_message;
  var m_pickHtml = "";

  //create a picklist
  var buildPick = function()
  {
    //reinitialize
    m_pickHtml = "";

    for (i=0; i < m_pickList.length; i++)
    {
      if ( m_pickList[i].fulladdress.toString().toLowerCase() == "true" )
      {
        m_pickHtml += "<tr><td NOWRAP><a href='#' class='QAS_StepIn' moniker='" + m_pickList[i].moniker + "'>" + m_pickList[i].addressText + "</a></td><td NOWRAP><a href='#' class='QAS_StepIn' moniker='" + m_pickList[i].moniker + "'>" + m_pickList[i].postCode + "</a></td></tr>";
      }
      else
      {
        m_pickHtml += "<tr><td NOWRAP>" + m_pickList[i].addressText + "</td><td NOWRAP>" + m_pickList[i].postCode + "</td></tr>";
      }
    }
  }

  //create a picklist for multiple address, all items must be clickable
  var buildMultPick = function()
  {
    //reinitialize
    m_pickHtml = "";

    for (i=0; i < m_pickList.length; i++)
    {
      if ( m_pickList[i].fulladdress.toString().toLowerCase() == "true" )
      {
        m_pickHtml += "<tr><td NOWRAP><a href='#' class='QAS_StepIn' moniker='" + m_pickList[i].moniker + "'>" + m_pickList[i].addressText + "</a></td><td NOWRAP><a href='#' class='QAS_StepIn' moniker='" + m_pickList[i].moniker + "'>" + m_pickList[i].postCode + "</a></td></tr>";
      }
      else
      {
        m_pickHtml += "<tr><td NOWRAP><a href='#' class='QAS_Refine' moniker='" + m_pickList[i].moniker + "'>" + m_pickList[i].addressText + "</a></td><td NOWRAP><a href='#' class='QAS_Refine' moniker='" + m_pickList[i].moniker + "'>" + m_pickList[i].postCode + "</a></td></tr>";
      }
    }
  }

  //build display of original address and button to click
  var buildRightSide = function(callback)
  {
    var origHtml = "";

    for (i=0; i < m_orig.length; i++)
    {
      origHtml += "<tr><td>" + m_orig[i] + "</td></tr>";
    }

    $(".QAS_RightDetails").html(
      "<div class='QAS_RightSidePrompt'>" +
        "<div class='QAS_RightSidePromptText'>" +
          QAS_PROMPTS.RightSide.prompt + //"&nbsp;[<a href='#' id='QAS_Edit'>" + QAS_PROMPTS.RightSide.edit + "</a>]" +
        "</div>" +
        //"<br />"  +
      "</div>" +
      //"<br />"  +
      "<table>" +
        origHtml  +
      "</table>"  +
      //"<br />"  +
      "<input type='button' id='QAS_AcceptOriginal' value='" + QAS_PROMPTS.RightSide.button + "' />"  +
      "<span class='QAS_EditLink'><a href='#' id='QAS_Edit'>" + QAS_PROMPTS.RightSide.edit + "</a></span>" +
      "<div class='QAS_DeliverableWarning'>"  +
        QAS_PROMPTS.RightSide.warning +
      "</div>"
    );

    $('#QAS_AcceptOriginal').button();

    //assign onclick for accepting original address
    $('#QAS_AcceptOriginal').click(
      function() {
        $('#QAS_Dialog').dialog('close');
        callback();
      }
    );

    //assign onclick for edit button
    $('#QAS_Edit').click(
      function() {
        $('#QAS_Dialog').dialog('close');
        m_editCall();
      }
    );
  }

  //load div tags to page and set modal dialogs
  var load = function()
  {
    //remove the dialog if it already exists
    $("#QAS_Dialog").remove();
    $("#QAS_Wait").remove();

    //add div tag to page
    $(document.body).append(
      "<div id='QAS_Dialog' title='" + QAS_PROMPTS.title + "'>" +
        "<div class='QAS_Header ui-state-highlight'></div>" +
        "<div class='QAS_Prompt'>"  +
          "<div class='QAS_PromptText'></div>"  +
          "<div class='QAS_PromptData'></div>"  +
          "<div class='QAS_Input'></div>" +
        "</div>"  +
        "<div class='QAS_RightDetails'></div>"  +
        "<div class='QAS_Picklist'>"  +
          "<div class='QAS_MultPick'></div>"  +
          "<div class='QAS_ShowPick'></div>"  +
          "<div class='QAS_Pick'></div>"  +
        "</div>"  +
      "</div>"  +
      "<div id='QAS_Wait' title = '" + QAS_PROMPTS.waitMessage + "'></div>"
    );

    //add jqueryui modal dialog to div tag, for user interaction
    $("#QAS_Dialog").dialog(
    {
      modal: true,
      //height: 450,  ////causes issues with IE
      width: 650,
      autoOpen: false,
      closeOnEscape: false,
      resizable: false,
      draggable: false
    });

    //add jqueryui modal dialog to div tag, for waiting dialog
    $("#QAS_Wait").dialog(
    {
      modal: true,
      height: 90,
      width: 445,
      autoOpen: false,
      closeOnEscape: false,
      resizable: false,
      draggable: false
    });

    //add slide toggle to show pick list
    $(".QAS_ShowPick").click(function()
    {
      $(".QAS_Pick").slideToggle("slow");
    });

    //re-center popup when window is resized
    $(window).resize(function()
    {
      $("#QAS_Dialog").dialog("option", "position", 'center')
    });
  }

  //constructor
  load();

} //end Interface Class


var SVUBase = SVUBase || {};

SVUBase.setSessionStateObj = function(name, value){
    sessionStorage.setItem(name, JSON.stringify(value));
};

SVUBase.getSessionStateObj = function(name){
    return JSON.parse(sessionStorage.getItem(name));
};

SVUBase.hasDefinedValue = function(value){
    return value !== undefined && value !== null;
};

// needed for 'falsy' values that are actually values that need to be
// seen as true for things like urls, where &test=0 should evaluate to a value
SVUBase.hasVisibleValue = function(value){
    return SVUBase.hasDefinedValue(value) && value !== "";
};

SVUBase.isString = function(val){
    return typeof val === 'string' || val instanceof String;
};

// makes sure that either a string "true" or boolean true returns a boolean of true
// since both "false" and "true" will evaluate to true
SVUBase.isBooleanTrue = function(val){
    return val === true || (SVUBase.isString(val) && val.toLowerCase() === "true");
};

// returns a default value if the key/value pair doesn't have the expected key
SVUBase.getSafeObjectValue = function(obj, key, defaultValue){
    return obj && SVUBase.hasDefinedValue(obj[key]) ? obj[key] : defaultValue;
};

// elements earlier in the valuesArr should have a higher precedence.
// and this will return the first element that has a visible value attached to it,
// and if no item is found, it will return the fallback value
// -- value returned will be non null, and not an empty string.
SVUBase.getValueByPrecedence = function(valuesArr, fallbackValue){
    var found = false;
    var foundValue = undefined;

    for(var i = 0; i < valuesArr.length && !found; i++){
        var currentValue = valuesArr[i]
        if(SVUBase.hasVisibleValue(currentValue)){
            foundValue = currentValue;
            found = true;
        }
    }

    return found ? foundValue : fallbackValue;
};
var SVUConstants = SVUConstants || {};

SVUConstants.MAIN_SCROLL_CONTAINER = "div.page_wrapper";
SVUConstants.PARTIALS_DIR = "/etc/designs/svu-retail-site/clientlib-site/partials/";
SVUConstants.GMAPS_CLIENT_ID = "gme-supervaluinc";
// The CouponHelper object is essentially a helper object to centralize functionality into one place.  However,
// since there are many different implementations of the coupons, only the most basic functionality is added here.
// The rest of the functionality that can be thought of as 'coupon helping' functions are found on the specific
// pages where they are needed.  This object should be loaded before those are, since some of their functionality
// may depend on this more 'basic' level.

var CouponHelper = CouponHelper || {};

// way to namespace some of our constants.  Some other constants are also on the page specific features where they are necessary
CouponHelper.KEY_COUPON_ADDED = "couponAdded";
CouponHelper.KEY_COUPON_ADDED_ID = "couponAddedId";
CouponHelper.KEY_COUPON_ADDED_NAME = "couponAddedName";
CouponHelper.KEY_COUPON_ADDED_TYPE = "couponAddedType";
CouponHelper.KEY_FROM_COUPONS_PAGE = "fromCoupons";
CouponHelper.ERROR_ADDING_TO_CARD_MSG = "Sorry, there was an issue while adding this coupon to your account.\n Please let us reload the page.";
CouponHelper.NUM_REMAINING_TO_SHOW_DAYS_LEFT = 3;

CouponHelper.TYPES = {
    WISHABI: "wishabi",
    DIGITAL: "digital"
};

CouponHelper.stopAddingCoupon = false;

CouponHelper.couponAddToShoppingList = function(coupon, successCallback) {
    if(coupon){
        if(FirebaseHelper.isTurnedOn()){
            FirebaseHelper.addCouponItem(coupon, function(err){
                if(err){
                    successCallback(false, coupon.name, FirebaseHelper.currentListItems);
                } else {
                    successCallback(true, coupon.name, FirebaseHelper.currentListItems);
                }
            });
            
        } else {
            successCallback(false, coupon.name);
        }
    }
};

CouponHelper.couponAddToCard = function(coupon) {
    // Since the setupToAdd function is called right before actually adding coupon,
    // it should also check to make sure that the coupon isn't on your card already (in case
    // the coupon was 'added' and then the user logged in and it turns out that the coupon was
    // already on their card)
    if(coupon.setupToAdd){
        coupon.setupToAdd(coupon.id);
    }
    if(!CouponHelper.stopAddingCoupon){
        $.ajax({
            type: 'POST',
            cache: false,
            url: '/services/soap/coupon/coupons',
            dataType: 'json',
            data: {
                'couponId': coupon.id
            },
            success: function(data) {
                if(data.actionSucceeded){
                    CouponHelper.couponAddToShoppingList(coupon, coupon.listCallback);
                }
                coupon.cardCallback(data.actionSucceeded, coupon.id, data);
            },
            error: function(jqXHR, textStatus, errorThrown) {
                coupon.cardCallback(false, coupon.id);
            },
            complete: function(){
                if(coupon.scope){
                    coupon.scope.$apply();
                }
            }
        });
    }

    // reset since user should be able to try adding other coupons to card again
    CouponHelper.stopAddingCoupon = false;
};

// After coupons are added to a shopping list, some functionality needs to take place, such as refreshing
// the shopping list widget.  If more functionality is needed on a specific coupon page, my suggestion
// would be to define a new addToList callback there, and then call this function first before adding
// any additional functionality
CouponHelper.genericAddToListCallback = function(isSuccess, couponName, data){
    if(isSuccess){
        ShoppingListHelper.refreshShoppingListManager(data);
    }
};

// When a user adds a coupon to their card, we need to save the coupon information somewhere if
// they haven't logged in yet, since they will need access to it after a login (forced page reload).
// So, we store it in session storage, but remember to remove it after the coupon has been added
CouponHelper.saveAddCouponMetaInfo = function(couponId, couponName, couponType){
    var coupon = {};
    coupon[CouponHelper.KEY_COUPON_ADDED_ID] = couponId;
    coupon[CouponHelper.KEY_COUPON_ADDED_NAME] = couponName;
    coupon[CouponHelper.KEY_COUPON_ADDED_TYPE] = couponType;
    SVUBase.setSessionStateObj(CouponHelper.KEY_COUPON_ADDED, coupon);
};

 // This function is used as the main entry point for handling all the logic related to adding a
 // coupon to a card once it has been 'chosen' to be added by a customer.
 // @param listCallback the callback that happens after the coupon has been added to shopping list
 // @param cardCallback the callback that happens after the coupon has been added to the card
 // @param setupToAdd the function that will execute right before adding to card.
 //        This is useful for changing button states, etc., since we don't know when a user
 //        will finish with the sign in flow otherwise. (optional param, so test for use)
CouponHelper.addCouponClicked = function(couponId, couponName, couponType, listCallback, cardCallback, setupToAdd, scope) {
    var couponClicked = {
        id: couponId,
        name: couponName,
        svuType: couponType,
        listCallback: listCallback,
        cardCallback: cardCallback,
        setupToAdd: setupToAdd,
        scope: scope
    };

    // not logged in and first coupon click
    if (!UserHelper.isLoggedIn()) {
        // Add the coupon to session storage to make sure it can get added to a users card after login
        CouponHelper.saveAddCouponMetaInfo(couponClicked.id, couponClicked.name, couponClicked.svuType);
        SimpleSignup.app = new SimpleSignup.Signin();
        SimpleSignup.app.data.couponClicked = couponClicked; // simple signup handles adding the item to list/card
        SimpleSignup.app.data.shouldReload = true;
        SimpleSignup.app.init();
    // handle social signup here since we have all the correct coupon data already
    } else if (UserHelper.isSocialSignup()){
        UserHelper.handleSocialSignup(couponClicked);
    } else if (UserHelper.isNewSocialSignin()){
        UserHelper.handleSocialSignin(couponClicked);
    // all other scenarios, just add
    } else {
        CouponHelper.couponAddToCard(couponClicked);
    }
};

// When a user logs in, the page is refreshed with a couponId added to the query string.  This function is
// meant to handle the logic for dealing with that specific scenario on all the pages where coupons
// can be added upon login
CouponHelper.tryToAddLoginCoupon = function(addToListCallback, addToCardCallback, addSetup, scope){
    var couponInfo = SVUBase.getSessionStateObj(CouponHelper.KEY_COUPON_ADDED);
    if(UserHelper.isLoggedIn() && couponInfo){
        sessionStorage.removeItem(CouponHelper.KEY_COUPON_ADDED);
        CouponHelper.addCouponClicked(
            couponInfo[CouponHelper.KEY_COUPON_ADDED_ID],
            couponInfo[CouponHelper.KEY_COUPON_ADDED_NAME],
            couponInfo[CouponHelper.KEY_COUPON_ADDED_TYPE],
            addToListCallback,
            addToCardCallback,
            addSetup,
            scope);
    }
};
var FormHelper = FormHelper || {};

// adds ability to move to next item the input field the user is currently on reaches
// its maxlength.  
// Usage: add data-jumpable to a dom parent of all inputs that you want this to be enabled on
FormHelper.addJumpableHandlers = function(input){
    var $input = $(input);
    var inputVal = FormHelper.getTrimmedVal($input);
    if(inputVal && inputVal.length === FormHelper.getMaxLength($input)){
        var $form = $input.closest('[data-jumpable]');
        var $inputs = $form.find('input, select').not('[type="hidden"], [type="submit"]');
        var index = $inputs.index($input);
        if(index + 1 < $inputs.length){
            $inputs.get(index + 1).focus();
        }
    }
};

FormHelper.getTrimmedVal = function(input){
    var $input = $(input);
    var val = undefined;
    if($input){
        val = $input.val() ? $input.val().trim() : $input.val();
    }
    return val;
};

FormHelper.isDisabled = function(item){
    var $item = $(item);
    return $item.hasClass('disabled') || SVUBase.hasDefinedValue($item.attr('disabled'));
};

// regexes are used for direct field validation, and generally should have an attached error message.
FormHelper.REGEXES = {
    firstname: [/^[a-z\-\s]{1,30}$/i, "<strong>Whoops!</strong> Your name should only contain letters and should not be more than 30 characters."],
    city: [/^[\.a-z\-\s]{1,40}$/i, "<strong>Whoops!</strong> Your city should only contain letters and should not be more than 40 characters."],
    address: [/^[^<>]{1,255}$/, "<strong>Whoops!</strong> Your address should not contain special characters and should not be more than 255 characters."],
    alpha: [/^[a-z]+$/i, "<strong>Whoops!</strong> This field should only contain alphabetic characters."],
    alphadash: [/^[a-z\-\s]{1,30}$/i, "<strong>Whoops!</strong> Your name should only contain letters and dashes and should not be more than 30 characters."],
    storezip: [/^[0-9]{5}(-[0-9]{4})?$|^[,a-zA-Z-\s]+$/i, "<strong>Whoops!</strong> This doesn't look like a valid Zip OR City/State."],
    anyinput: [/\S/],
    rewardsnum: [/^[0-9]+$/, "<strong>Whoops!</strong> Your Rewards Number should only contain numbers."],
    linkaccount: [/\S/, "<strong>Whoops!</strong> This doesn't look like a valid username or email address."],
    login: [/^[\w&_.@\-]{6,20}$/i, "<strong>Whoops!</strong> This should be 6 to 20 characters and only contain letters, numbers, or & _ . @ -"],
    zip: [/^[0-9]{5}$/, "<strong>Whoops!</strong> Your zip code should be <strong>5 digits</strong> and <strong> only numbers</strong>."],
    characters2: [/^\b\d{2}\b/, "<strong>Whoops!</strong> This section should be 2 digits."],
    characters3: [/^\b\d{3}\b/, "<strong>Whoops!</strong> This section should be 3 digits."],
    characters4: [/^\b\d{4}\b/, "<strong>Whoops!</strong> This section should be 4 digits."],
    characters5: [/^\b\d{5}\b/, "<strong>Whoops!</strong> This section should be 5 digits."],
    characters7: [/^\b\d{7}\b/, "<strong>Whoops!</strong> This section should be 7 digits."],
    characters10: [/^\b\d{10}\b/, "<strong>Whoops!</strong> This section should be 10 digits."],
    characters11: [/^\b\d{11}\b/, "<strong>Whoops!</strong> This section should be 11 digits."],
    numphone: [/^[0-9]+$/, "<strong>Whoops!</strong> This section should only contain numbers."],
    number: [/^[0-9]+$/, "<strong>Whoops!</strong> This section should only contain numbers."],
    cardnum: [/^[0-9]+$/, "<strong>Whoops!</strong> Your card number should only contain numbers."],
    email: [/^([\w\!\#$\%\&\'\*\+\-\/\=\?\^\`{\|\}\~]+\.)*[\w\!\#$\%\&\'\*\+\-\/\=\?\^\`{\|\}\~]+@((((([a-z0-9]{1}[a-z0-9\-]{0,62}[a-z0-9]{1})|[a-z])\.)+[a-z]{2,20})|(\d{1,3}\.){3}\d{1,3}(\:\d{1,5})?)$/i, "<strong>Whoops!</strong> This looks like an invalid email address."],  
    password: [/^[\w&_.@\-]{6,20}$/i, "<strong>Whoops!</strong> This should be 6 to 20 characters and only contain letters, numbers, or & _ . @ -"]
};

// Returns an array of strings that need to be tested for the current input using the REGEXES object
FormHelper.getValidationTypes = function(input){
    var $input = $(input);
    var dataValidation = $input.attr('data-validation');
    var maxLength = FormHelper.getMaxLength(input);
    var maxLengthRequired = SVUBase.hasDefinedValue($input.attr('data-maxlength-required'));
    var validationTypes = [];
    if(dataValidation){
        validationTypes.push(dataValidation);
    }
    if(maxLengthRequired && maxLength){
        validationTypes.push("characters" + maxLength);
    }
    return validationTypes;
};

// returns the integer version of the maxlength, or undefined
FormHelper.getMaxLength = function(input){
    var $input = $(input);
    var maxLength = parseInt($input.attr('maxlength') || $input.attr('data-maxlength'));
    return maxLength;
};

FormHelper.isRequired = function(item){
    var $item = $(item);
    return SVUBase.hasDefinedValue($item.attr('required')) || SVUBase.hasDefinedValue($item.attr('data-required'));
};

// since not all types of inputs actually enforce maxlength, this slices anything beyond maxlength to ensure that it uses maxlength attr
FormHelper.ensureMaxLength = function(input){
    var $input = $(input);
    var inputVal = $input.val();
    var maxLength = FormHelper.getMaxLength(input);
    if(maxLength && inputVal){
        $input.val(inputVal.slice(0, maxLength));
    }
};

// DEPENDS on the error message being the sibling DOM element after it, and will fill it with the message
// and display the message in the case of a validation error
FormHelper.showError = function(input, message){
    var $input = $(input);
    var $error = $input.next();
    if($error && $error.hasClass("error")){
        if(message){
            $error.html(message);
        }
        $error.show();
    } else if($error && $error.hasClass('ss-popup-box')){
        if(message){
            $error.html(message);
        }
        if($error.hasClass('ss-popup-box') && !$error.hasClass("ss-popup-transition")){
            $error
                .fadeIn(200, function(){
                    $error.addClass("ss-popup-transition");
                });
           setTimeout(function(){
                $error
                    .removeClass("ss-popup-transition")
                    //.delay(300)
                   // .fadeOut(300);
            }, 5000);
        } 
    } else {
        // do nothing
    }
};

// DEPENDS on the error message being the sibling DOM element after it, and will hide the message if necessary
FormHelper.hideError = function(input){
    var $input = $(input);
    var $error = $input.next();
    if($error && ($error.hasClass("error") || $error.hasClass('ss-popup-box'))){
        $error.hide();
    }
};

// Does a basic check that all required items are filled.  This also needs to handle 
// sub-items, so group validation will work as well.  So, finds the basic set of required attributes,
// then determines if they are already inputs, or if it needs to dig deeper within the form to get the 
// required inputs.  Returns true if all required inputs/selects have values, false otherwise.
// Useful to use this for a basic check on form status overall
FormHelper.passesBasicRequiredCheck = function(input){
    var $input = $(input);
    var $form = $input.closest('form');
    var $requiredItems = $form.find('[required], [data-required]');
    var $inputs = [];
    var passesValueCheck = FormHelper.validatesFormRequiresValue($form);
    for(var i = 0; i < $requiredItems.length && passesValueCheck; i++){
        var $required = $($requiredItems[i]);
        if($required.is('input') || $required.is('select')){
            $inputs.push($required);
        } else {
            var $nestedInputs = $required.find('input, select');
            $inputs.concat($nestedInputs);
        }
    }
    for(var j = 0; j < $inputs.length && passesValueCheck; j++){
        var $el = $($inputs[j]);
        var inputVal = FormHelper.getTrimmedVal($el);
        if(!inputVal){
            passesValueCheck = false;
        }
    }
//    console.log("passesBasicRequiredCheck: " + passesValueCheck);
    return passesValueCheck;
};

// Used for initial check of a form to make sure that some initial validation is done if any of hte form is required
// Usage:  add a data-needs-input to the form element.  This will check that at least one item from the inputs with data-validation
// attributes will have information in them.
FormHelper.validatesFormRequiresValue = function(form){
    var $form = $(form);
    var passesTest = true;
    if($form.attr('data-needs-input')){
        passesTest = false;
        var $inputs = $form.find('[data-validation]');
        for(var i = 0; i < $inputs.length && !passesTest; i++){
            passesTest = $($inputs[i]).val();
        }
    }
//    console.log("validatesFormRequiresValue: ", passesTest);
    return passesTest;
}

// validates whether a single input meets the required attribute requirements -- having a value.
// Also, adds some styling classes in case it fails validation.
// If blurring, an error is displayed.
FormHelper.validatesRequired = function(input, isBlur){
    var $input = $(input);
    var valid = false;
    if(FormHelper.isRequired(input)){
        $input.val(FormHelper.getTrimmedVal($input));
        if($input.val()){
            valid = true;
        } else {
            valid = false;
        }
        if(valid){
            $input.removeClass("invalid-input");
            $input.removeClass('invalid-styled');
            FormHelper.hideError(input);
        } else {
            $input.addClass("invalid-input");
            if(isBlur){
                FormHelper.showError(input, "<strong>Whoops!</strong> This field is required.");
                $input.addClass('invalid-styled');
            }
        }
    } else {
        valid = true;
    }
//    console.log("validates Required: " + valid);
    return valid;
};

// validates group requirements.  Since some items are validated base on their logical 'grouping', 
// this will validate whether the inputs meet the requirements of the group.
// USAGE----------------------------
// Add 'data-group-validation' and 'data-group-validation-count="num"' to a parent DOM element
// of the group items, and a 'data-group-item' attribute to each individual input/select.  Also,
// if the group is required to be filled, add a required attribute to the GROUP dom element.
// Replace 'num' in data-group-validation-count="num" with the amount of items that are needed to validate the group 
// (for example, if we need 2 of 3 inputs validated, add 'data-group-item' to all 3 items, and only set data-group-validation-count="2" 
// to the parent element).  If the required attribute isn't added ot the parent DOM element, then
// as long as NO inputs have values, it will still pass group validation
//----------------------------------
// This also adds styling classes to the group parent container if it fails group validation.
// If blurring, an error is displayed.
FormHelper.validatesGroups = function(input, isBlur){
    var $input = $(input);
    var valid = false;
    var $parent = $input.closest('[data-group-validation]');
    if($parent.length){
        var $inputs = $parent.find('[data-group-item]');
        var inputsNeeded = parseInt($parent.attr('data-group-validation-count'));
        var inputsEntered = 0;
        var inputsBlank = 0;
        $inputs.each(function(index, el){
            var $el = $(el);
            var inputVal = FormHelper.getTrimmedVal($el);
            if(inputVal){
                inputsEntered++;
            } else {
                inputsBlank++;
            }
        });
        if(inputsEntered >= inputsNeeded || (!FormHelper.isRequired($parent) && inputsBlank === $inputs.length)){
            valid = true;
        }
        if(valid){
            $parent.removeClass("invalid-group");
            $parent.removeClass("invalid-styled");
            FormHelper.hideError($parent);
        } else {
            $parent.addClass("invalid-group");
            if(isBlur){
                FormHelper.showError($parent);
                $parent.addClass("invalid-styled");
            }
        }
    } else {
        valid = true;
    }
//    console.log("validates Group: " + valid);
    return valid;
};

// This checks the form for any input/select that has the 'data-matching-item' attribute
// and ensures that their values are an exact match.  If blurring, an error is displayed.
FormHelper.validatesMatching = function(input, isBlur){
    var $input = $(input);
    var $parent = $input.closest('form');
    var valid = false;
    var inputsEntered = 0;
    if($parent.length){
        var $inputs = $parent.find('[data-matching-item]');
        if($inputs.length){
            var $currentInput = $($inputs[0]);
            var inputVal = FormHelper.getTrimmedVal($currentInput);
            var original = inputVal;
            var matching = true;
            for(var i = 0; i < $inputs.length && matching; i++){
                $currentInput = $($inputs[i]);
                inputVal = FormHelper.getTrimmedVal($currentInput);
                if(inputVal !== original){
                    matching = false;
                }
            }
            valid = matching;
        } else {
            valid = true;
        }
        if(valid){
            $inputs.each(function(index, el){
                $(el).removeClass("invalid-matching");
                $(el).removeClass("invalid-styled");
                FormHelper.hideError(el);
            });
        } else {
            $inputs.each(function(index, el){
                $(el).addClass("invalid-matching");
            });
            if(isBlur){
                $inputs.each(function(index, el){
                    FormHelper.showError(el, "<strong>Whoops!</strong> These fields need to match.");
                    $(el).addClass("invalid-styled");
                    setTimeout(function(){
                        $(el).removeClass("ss-popup-transition")
                            .delay(300);
                         },5000);                    
                    });
            }
        }
    } else {
        valid = true;
    }
//    console.log("validates Matching: " + valid);
    if(valid)
    return valid;
};

// Validates a single input on the associated REGEX, it will also 
// pass any item that isn't required and doesn't have any value.
// If blurring, an error is displayed.
FormHelper.validatesRegex = function(input, isBlur){
    var $input = $(input);
    var inputVal = FormHelper.getTrimmedVal($input);
    var valid = false;
    var errorMessage = "";
    var showErrorNow = isBlur;
    if(inputVal || FormHelper.isRequired(input)){
        var validationTypes = FormHelper.getValidationTypes(input);
        var passesTest = true;
        for(var i = 0; i < validationTypes.length && passesTest; i++){
            var validationInfo = FormHelper.REGEXES[validationTypes[i]];
            if(validationTypes[i] && validationInfo){
                var fieldRegex = validationInfo[0];
                errorMessage = validationInfo[1];
                if(!fieldRegex.test(inputVal)){
                    passesTest = false;
                } 
            } 
        }
        if(passesTest){
            valid = true;
        }
    } else {
        valid = true;
    }
    var rawInput = $input ? $input.context : input;
    if(rawInput && rawInput.type === "number" && rawInput.validity && !rawInput.validity.valid){
        valid = false;
        errorMessage = "<strong>Whoops!</strong>  This section should only contain numbers";
        showErrorNow = true;
    }

    if(valid){
        $input.removeClass('invalid-input');
        $input.removeClass("invalid-styled");
        FormHelper.hideError(input);
    } else {
        $input.addClass('invalid-input');
        if(showErrorNow && errorMessage){
            FormHelper.showError(input, errorMessage);
            $input.addClass("invalid-styled");
        }
    }
//    console.log("validatesRegex: " + valid);
    return valid;
};

// checks if there are any basic errors on the form applied in other validation functions and does a basic
// required check since this is the decider whether to show or disable the submit button. 
FormHelper.formValidates = function(input){
    var $input = $(input);
    var $form = $input.closest('form');
    var $childrenInvalid = $form.find('.invalid-group, .invalid-matching, .invalid-input').length;
    var $selfInvalid = $form.hasClass('invalid-group') || $form.hasClass('invalid-matching') || $form.hasClass('invalid-input');
    return (!$childrenInvalid && !$selfInvalid && FormHelper.passesBasicRequiredCheck(input));
};

// called on 'input' event and does all of the required tests on an input and decides whether to display or disable the 
// submit button on every input
FormHelper.validateInput = function(input){
    var $input = $(input);
    var $form = $input.closest('form');
    var $submit = $form.find('input[type="submit"], submit, button[type="submit"]');
    FormHelper.validatesRequired(input);
    FormHelper.validatesGroups(input);
    FormHelper.validatesMatching(input);
    FormHelper.validatesRegex(input);

    if(FormHelper.formValidates(input)){
        $submit.removeAttr("disabled");
        $submit.removeClass("disabled");
    } else {
        $submit.attr("disabled", "true");
        $submit.addClass("disabled");
    }
};

// called on the 'blur' event and does all required checks a final time, and decides to show errors if necessary.
FormHelper.validateInputBlur = function(input){
    var $input = $(input);
    var $form = $input.closest('form');
    FormHelper.validatesRequired(input, true);
    FormHelper.validatesGroups(input, true);
    FormHelper.validatesMatching(input, true);
    FormHelper.validatesRegex(input, true);
};

FormHelper.isNumberKey = function(evt){
    // top row number keys and numpad number keys
    return (!evt.shiftKey && evt.keyCode >= 48 && evt.keyCode <= 57) || (evt.keyCode >= 96 && evt.keyCode <= 105);
};

FormHelper.isCopyPasteSelect = function(evt){
    // ctrl/cmd a, c, x, v
    return (evt.ctrlKey || evt.metaKey) && ($.inArray(evt.keyCode, [65, 67, 88, 86]) !== -1);
};

FormHelper.isMovementKey = function(evt){
    // delete, backspace, tab, escape, enter, end, home, left, up, right, down
    return $.inArray(evt.keyCode, [46, 8, 9, 27, 13, 110, 35, 36, 37, 38, 39, 40]) !== -1;
};
var SVUMisc = SVUMisc || {};

// used to get the difference between where the mobile menu shows up and the header on widetemplate
SVUMisc.getMobileMenuHeight = function(){
    return $(window).height() - ($(".ff-wrapper").height() + $(".header_wrapper").height());
}

// turns scrolling on main content area off while mobile menu is open
SVUMisc.setMobileVisible = function(){
    $("div.page_wrapper.widetemplate").css("overflow","hidden");    
    $(".widetemplate #offCanvas").css({"overflow":"auto", "height": SVUMisc.getMobileMenuHeight()});
}

// Placeholder modernizr thing
SVUMisc.placeHolder = function ($element) {
    var $elem = $element || $('input[placeholder]');
    if (!Modernizr.input.placeholder && !$elem.hasClass('placeholder-form-validation')) {
        $elem.each(function (index, el) {
            $(el).attr('value', $(this).attr('placeholder')).on('focus', function () {
                $(this).val('');
            }).on('blur', function () {
                if (!$(this).val()) {
                    $(this).val($(this).attr('placeholder'));
                }
            });
        });
    }
};
var PageHelper = PageHelper || {};

PageHelper.MESSAGE_BEFORE_PAGE_RELOAD = "Your window has been idle for long time, please let us reload the page.";

// ripped from utilitynav.jsp
PageHelper.loginWidgetAjax = function (callback) {
    if(SVUMaster.utilityNavPath && !SVUBase.isBooleanTrue(SVUMaster.isEditMode)){
        $.ajax({
            url: SVUMaster.utilityNavPath,
            cache: false,
            success: function (data) {
                if (callback) {
                    callback();
                }
                $('.utility-nav-container').each(function(index, el){
                    $(el).html(data);
                });
                var response = $('<html />').html(data);
                var secondResponse = $('<html/>').html(data);

                // only care about the list of links in footer, not the link to my account dropdown
                var userLinks = response.find('.sign-in-links');
                $('.footer-account-links').html(userLinks);

                // only care about the list of links in main menu, not my account dropdown or log out/log in/create
                var $mobileLinksContainer = $('.my-tools-menu-container');
                var $pureUserLinks = secondResponse.find('.my-tools-utility');
                if($mobileLinksContainer.length && $pureUserLinks.length){
                    var $myToolsLinksContainer = $mobileLinksContainer.find('.my-tools-links');
                    if($myToolsLinksContainer.length){
                        $myToolsLinksContainer.html($pureUserLinks);
                        $mobileLinksContainer.show();
                    }
                }
            },
            dataType: 'html'
        });
    }
    
};

// store select breadcrumb
PageHelper.fireMyStoreAjax = function () {
    $.ajax({
        url: SVUMaster.myStoreAjaxPath,
        cache: false,
        dataType: 'html',
        success: function (data) {
            $('#store-name').replaceWith(data);
            if (SVUMaster.singleStoreEntity) {
                $('.change-store').hide();
            } 
        }
    });
};

// Accessibility Toggle and cookie set/remove.
PageHelper.accessibilityToggle = function() {
    if (SVUBase.isBooleanTrue($.cookie('accessibility-color'))) {
        $('.accessibilityToggle').text('Default View');
        $('head').append('<link rel="stylesheet" type="text/css" id="accessView" href="/etc/designs/svu-retail-accessibility/accessibility/clientlib/styles/style.css">');
    } else {
        $('.accessibilityToggle').text('Accessibility View');
        $('#accessView').remove();
    }
}

PageHelper.SVGMapping = {
    "caret-up": SVUMaster.platformAssetsPath + "/common-icons/site/font-awesome/icon_caret_up_thin.svg",
    "caret-down": SVUMaster.platformAssetsPath + "/common-icons/site/font-awesome/icon_caret_down_thin.svg"
};

PageHelper.equalizeHeights = function($items){
    var maxHeight = Math.max.apply(
        Math, $items.map(function() {
            return $(this).height();
        }).get()
    );
    $items.height(maxHeight);
};

PageHelper.resolvePath = function(link){
    var resolvedLink = link;
    // only remove the root content path where actually hosted to shortened url, then local still works as expected
    if(window.location.hostname !== "localhost" && link){
        resolvedLink = link.replace(SVUMaster.rootContentPath, "");
    }
    return resolvedLink;
};

PageHelper.refreshThePage = function(reloadAfter){
	var time = new Date().getTime();
    $(document.body).bind("mousemove keypress", function(e) {
        time = new Date().getTime();
    });

    function refresh() {
        if(new Date().getTime() - time >= reloadAfter){ 
        	SimpleSignup.app = new SimpleSignup.PageRefresh({
                shouldReload: true,
            });
            SimpleSignup.app.init();
        }else {
            setTimeout(refresh, 30000);
        }
    }
    setTimeout(refresh, 30000);
};
var SearchHelper = SearchHelper || {};

SearchHelper.textSearch = function(searchString, searchLocation){
    return (searchLocation.toLowerCase().indexOf(searchString.toLowerCase()) !== -1);
};
var SecurityHelper = SecurityHelper || {};

//decode html entities.
SecurityHelper.decodeHtml = function() {
    var txt = document.createElement("textarea");
    txt.innerHTML =$('#edit-quantityText').val();
    $('#edit-quantityText').val(txt.value);
}
var ShoppingListHelper = ShoppingListHelper || {};

ShoppingListHelper.refreshShoppingListWidget = function () {
    if(FirebaseHelper.isTurnedOn()){
        ShoppingListHelper.refreshShoppingListManager(FirebaseHelper.currentListItems);
    }
};

ShoppingListHelper.addItemToFullList = function (itemText, itemQtyText) {
    //ajax POST call to the service.(url, data, callback function)
    if(itemText){
        var itemQtyText = itemQtyText || '1';
        if (itemQtyText === 'Quantity') {
            itemQtyText = '1';
        }
        
        if(FirebaseHelper.isTurnedOn()){
            FirebaseHelper.addManualItem(itemText, itemQtyText);
        } 
    }
};

ShoppingListHelper.refreshShoppingListManager = function (data) {
//    console.log("shopping list items coming in: ", data);
    var circledItems = [];
    //todo: this is messy. what was happening is that the shoppingList object was loading either some action url's for some links,
    //or a list of the items in the shopping list. The service call should contain both pieces of information,
    //but for now it is checking if a 'viewFullListUrl' exists - if so, it temporarily stores it while a real shopping list
    //is retrieved. then it retroactively adds the value back in, and refreshes the data on the page.
    if(FirebaseHelper.isTurnedOn()){
        var shoppingListItems = data;
//        console.log("shoppingListItems: ", shoppingListItems);
        if (shoppingListItems !== undefined) {
            for (var listItem in shoppingListItems){
                var currentItem = shoppingListItems[listItem];
                if(currentItem.source === 'ad' && currentItem.content_id){
//                    console.log("pushing item to circled items", currentItem);
                    circledItems.push(currentItem.content_id);
                }
            }
        }
    } 
    
    try {
        if (shoppingList) {
            shoppingList.setItems(circledItems);
        }
    } catch (e) {
        //minification is being weird.
    }
}

ShoppingListHelper.deleteShoppingListItem = function (item) {

    //we also delete from wishabi if on page

    $.ajax({
        type: 'POST',
        cache: false,
        dataType: 'json',
        url: '/services/shoppinglist.activelist.json',
        data: {
            action: 'deleteItem',
            remove: item
        },
        success: function (data) {
            ShoppingListHelper.refreshShoppingListManager(data);
        }
    });
};
var FirebaseHelper = FirebaseHelper || {};

FirebaseHelper.shoppingUser = {};

FirebaseHelper.isAuthorized = FirebaseHelper.isAuthorized ? FirebaseHelper.isAuthorized : false;

FirebaseHelper.DEFAULT_LIST_NAME = "My Shopping List";

FirebaseHelper.currentListItems = {};

FirebaseHelper.isTurnedOn = function(){
    if ( typeof firebase === "undefined" ) {
        return false;
    } else {
        return firebase && (SVUMaster.firebaseAPIKey
            || SVUMaster.firebaseAuthDomain || SVUMaster.firebaseDatabaseName
            || SVUMaster.firebaseProjectId || SVUMaster.firebaseBucket);
    }
};

FirebaseHelper.executeWhenReady = function(callback, testIndex){
    if(FirebaseHelper.isTurnedOn()){
        if(firebase.apps.length && FirebaseHelper.isAuthorized){
            callback(null); 
        } else {
            if(testIndex < 20){
                setTimeout(FirebaseHelper.executeWhenReady(callback, ++testIndex), 100);
            } else {
                callback("Unable to authorize with Firebase")
            }
        }
    } else {
        callback("Firebase unable to be turned on");
    }
};

FirebaseHelper.config = {
    apiKey: SVUMaster.firebaseAPIKey,
    authDomain: SVUMaster.firebaseAuthDomain,
    databaseURL: SVUMaster.firebaseDatabaseName,
    projectId: SVUMaster.firebaseProjectId,
    storageBucket: SVUMaster.firebaseBucket
};

// handle once authentication has happened
// if user already has a list, then gets the current active list, 
// otherwise it creates a new one.
FirebaseHelper.handleAuthState = function(user, callback){
    if (user != null) {
        FirebaseHelper.shoppingUser.userId = user.uid;
        FirebaseHelper.shoppingUser.isLoggedIn = true;
        var accountRef = firebase.database().ref('/accounts/' + FirebaseHelper.shoppingUser.userId);

        accountRef.once("value", function(accountSnapShot){
            var account = accountSnapShot.val();
            if (account) {
                FirebaseHelper.shoppingUser.activeList = account.active_list_id;
                callback(true);
            } else {
                //authenticated user but no user info so we need to initialize it
                var initialData = {};
                var defaultList = {
                    created_by: FirebaseHelper.shoppingUser.userId,
                    create_date: firebase.database.ServerValue.TIMESTAMP,
                    modified_date: firebase.database.ServerValue.TIMESTAMP,
                    list_name: FirebaseHelper.DEFAULT_LIST_NAME
                };
                var userListRef = FirebaseHelper.getUserListReference();
                var listRef = userListRef.push();
                listRef.set(defaultList);

                FirebaseHelper.shoppingUser.activeList = listRef.key;
                var initialAccountInfo = {
                    active_list_id: FirebaseHelper.shoppingUser.activeList,
                    add_clips: true
                };
                initialData['/accounts/' + FirebaseHelper.shoppingUser.userId] = initialAccountInfo;

                firebase.database().ref().update(initialData);
                callback(true);
            }
        });
    } else {
        callback(false);
    }
};

FirebaseHelper.authorize = function(callback){
    if(FirebaseHelper.isTurnedOn()){
        $.ajax({
            type: 'POST',
            cache: false,
            url: '/services/firebase/authorize',
            data: {
                projectId: SVUMaster.firebaseProjectId
            },
            success: function (res) {
                firebase.auth().signInWithCustomToken(res.token).then(callback, callback);
            },
            error: callback
        });         
    } else {
        callback();
    }
};

FirebaseHelper.initializeApplication = function(){
    // only initialize if there isn't already an application and we have the proper configurations
    if(FirebaseHelper.isTurnedOn() && !firebase.apps.length){
        firebase.initializeApp(FirebaseHelper.config);
    } 
};

FirebaseHelper.getUserListReference = function(){
    return firebase.database().ref('/shopping_lists/' + FirebaseHelper.shoppingUser.userId);
};

FirebaseHelper.getActiveListReference = function(){
    return firebase.database().ref("/list_items/" + FirebaseHelper.shoppingUser.userId + "/" + FirebaseHelper.shoppingUser.activeList);
};

FirebaseHelper.getItemReference = function(itemKey){
    return firebase.database().ref("/list_items/" + FirebaseHelper.shoppingUser.userId + "/" + FirebaseHelper.shoppingUser.activeList + "/" + itemKey);
};

FirebaseHelper.addItemToList = function(item, callback) {
    
    item.quantity = item.quantity ? parseFloat(item.quantity) : 1;
    item.content_id = item.content_id ? parseInt(item.content_id) : 1;
    if(UserHelper.isLoggedIn() && item.item_name && item.quantity){
        var listRef = FirebaseHelper.getActiveListReference();
        var itemRef = listRef.push();
        item.create_date = firebase.database.ServerValue.TIMESTAMP;
//        console.log("item sent to firebase: ", item);
        itemRef.set(item, callback);
        ShoppingListHelper.refreshShoppingListManager(FirebaseHelper.currentListItems);
    }
};

FirebaseHelper.addManualItem = function(itemName, itemQuantity, callback){
    var newItem = {};
    newItem.source = "userEntered";
    newItem.quantity = itemQuantity;
    newItem.item_name = itemName;
    
    FirebaseHelper.addItemToList(newItem, callback);
};

FirebaseHelper.addWeeklyAdItem = function(item, callback){
    var newItem = {};
    newItem.source = "ad";
    newItem.content_id = item.itemId;
    newItem.item_name = item.name;
    FirebaseHelper.addItemToList(newItem, callback);
};

FirebaseHelper.addCouponItem = function(coupon, callback){
    var newItem = {};
    newItem.source = "coupon";
    newItem.content_id = coupon.id;
    newItem.item_name = coupon.name;
    FirebaseHelper.addItemToList(newItem, callback);
};

FirebaseHelper.getItemKeyFromId = function(itemId){
    var retKey = "";
    for(var key in FirebaseHelper.currentListItems){
        var currentItem = FirebaseHelper.currentListItems[key];
        if(currentItem.content_id === itemId){
            retKey = key;
            break;
        }
    }
    return retKey;
};

FirebaseHelper.removeItem = function(itemKey) {
    if(itemKey){
        var itemRef = FirebaseHelper.getItemReference(itemKey);
        itemRef.remove();
        ShoppingListHelper.refreshShoppingListManager(FirebaseHelper.currentListItems);
    }
};
var SortHelper = SortHelper || {};

// for use with array.sort
SortHelper.textSort = function(a, b, isAscending){
    var aLower = a.toString().toLowerCase();
    var bLower = b.toString().toLowerCase();
    var comparison;
    if(isAscending){
        comparison = aLower < bLower ? -1 : aLower > bLower;
//        comparison = comparison ? 1 : 0; // to convert to integer values
    } else {
        comparison = aLower > bLower ? -1 : aLower < bLower;
//        comparison = comparison ? 1 : 0; // to convert to integer values for array sort
    }
    return comparison;
};

// for use with array.sort
SortHelper.numericSort = function(a, b, isAscending){
    return isAscending ? a - b : b - a;
};

SortHelper.MMDDYYtoDDMMYY = function(dateStr){
    var parsedDate = dateStr.split('/');
    return parsedDate[1] + '/' + parsedDate[0] + '/' + parsedDate[2];
};

//expects MM/DD/YY.
// converts to YYMMDD to properly order year as a string, which is then sortable
SortHelper.dateSort = function(a, b, isAscending){
    var aDateOrdered = SortHelper.MMDDYYtoDDMMYY(a);
    var bDateOrdered = SortHelper.MMDDYYtoDDMMYY(b);
    var flippedA = aDateOrdered.split('/').reverse().join('');
    var flippedB = bDateOrdered.split('/').reverse().join('');
//    console.log("calling with: " + flippedA + ", " + flippedB);
//    console.log("value: " + SortHelper.textSort(flippedA, flippedB, isAscending));
    return SortHelper.textSort(flippedA, flippedB, isAscending);
};

// sorts values from beginning of array to end of array passed in options arg.  Options is expected

//{
//    field: 'displayName',
//    sortFunction: SortHelper.textSort,
//    isAscending: true
//}
SortHelper.multiLevelSort = function(a, b, options){
    var retValue = 0;
    for(var i = 0; i < options.length && !retValue; i++){
        var currentSortLevel = options[i];
//        console.log(currentSortLevel);
        retValue = currentSortLevel.sortFunction(a[currentSortLevel.field], b[currentSortLevel.field], currentSortLevel.isAscending);
    }
    return retValue;
};

var UrlHelper = UrlHelper || {};

UrlHelper.cleanQueryString = function(queryString){
    // get rid of leading question mark if present
    if(queryString){
        queryString = queryString.trim();
        if(queryString.startsWith("?")){
            queryString = queryString.slice(1);
        }
    } else {
        queryString = "";
    }
    // convert browser + sign in url to actual encoded %20 sign
    return queryString.replace(/\+/g, "%20");
};

UrlHelper.getUrlParameter = function(key, query) {
    if(!query){
        // default to current url query string
        query = window.location.search;
    }
    query = UrlHelper.cleanQueryString(query);
    var keyValuePairs = query.split('&');
    var currentKeyValue;
    var i;

    for (i = 0; i < keyValuePairs.length; i++) {
        currentKeyValue = keyValuePairs[i].split('=');
        if (decodeURIComponent(currentKeyValue[0]) === key) {
            // decode and trim the value to make sure it is accurate post decode
            return SVUBase.hasDefinedValue(currentKeyValue[1]) ? decodeURIComponent(currentKeyValue[1]).trim() : "";
        }
    }
};

// given a query string, manipulate the value of a specific key and get the same
// query string back with the value changed in it.  If no newVal is provided,
// the key is removed from the string
UrlHelper.changeKeyValueInQueryString = function(queryStr, key, newVal){
    // make sure query is consistent, so get rid of the ? if prepends the rest of the string
    var returnedString = UrlHelper.cleanQueryString(queryStr);
    var origParams = returnedString.split("&");
    var newParams = [];
    var found = false;

    for(var i = 0; i < origParams.length; i++){
        var currentParam = origParams[i];
        if(currentParam){
            var isKeyToBeChanged = currentParam.startsWith(key + "=");
            if(isKeyToBeChanged && SVUBase.hasVisibleValue(newVal)){
                newParams.push(key + "=" + encodeURIComponent(newVal));
                found = true;
            } else if(!isKeyToBeChanged){
                newParams.push(currentParam);
            } else {
                found = true;
                // do nothing if no new val and it is the key to be changed (essentially removes the key from string)
            }
        }
    }

    // if it wasn't in the query string, add it with the new value
    if(!found && SVUBase.hasVisibleValue(newVal)){
        newParams.push(encodeURIComponent(key) + "=" + encodeURIComponent(newVal));
    }

    // make sure to put the ? back if there are items
    if(newParams.length > 0){
        returnedString = "?" + newParams.join("&");
    } else {
        returnedString = "";
    }
    return returnedString;
};

UrlHelper.jsonToQueryString = function(json){
    var queryStr = "";
    var items = [];

    for(var key in json){
        var value = json[key];
        if(key && SVUBase.hasVisibleValue(value)){
            items.push(encodeURIComponent(key) + "=" + encodeURIComponent(value));
        }
    }
    if(items.length > 0){
        queryStr = "?" + items.join("&");
    }
    return queryStr;
};

UrlHelper.queryStringToJSON = function(queryStr){
    var json = {};
    if(queryStr){
        queryStr = UrlHelper.cleanQueryString(queryStr);

        var params = queryStr.split("&");
        for(var i = 0; i < params.length; i++){
            var keyValue = params[i].split("=");
            if(keyValue.length === 2){
                var key = keyValue[0];
                var value = keyValue[1];
                if(key && SVUBase.hasVisibleValue(value)){
                    json[decodeURIComponent(key)] = decodeURIComponent(value);
                }
            }
        }
    }
    return json;
};
UrlHelper.getRecipeUrlParameter = function(key, query) {
    if(!query){
      //default to current url query string
      query = window.location.search;
    }
    query = UrlHelper.cleanQueryString(query);

    var currentKeyValue;
    currentKeyValue = query.split('=');
     if (decodeURIComponent(currentKeyValue[0]) === key) {
       // decode and trim the value to make sure it is accurate post decode       
       return SVUBase.hasDefinedValue(currentKeyValue[1]) ? decodeURIComponent(currentKeyValue[1]).trim() : "";
     }

};
var UserHelper = UserHelper || {};

UserHelper.isLoggedIn = function(){
    return (UserHelper.isLocalLogin() || UserHelper.isSocialLogin());
};

UserHelper.isLocalLogin = function(){
    return $.cookie('login-token') && !UserHelper.isSocialLogin();
};

UserHelper.isSocialLogin = function(){
    return SVUBase.isBooleanTrue($.cookie('social-login'));
};

UserHelper.isSocialSignup = function(){
    return UserHelper.isSocialLogin() && SVUBase.isBooleanTrue($.cookie('social-signup'));
};

UserHelper.isNewSocialSignin = function(){ 
    return UserHelper.isSocialLogin() && SVUBase.isBooleanTrue($.cookie('social-new-login'));
}

UserHelper.isAssociateLogin = function(){
    return UserHelper.isLoggedIn() && SVUBase.isBooleanTrue($.cookie('loggedInAssociate'));
};

UserHelper.hasBeenPromptedForAlternateId = function(){
  return SVUBase.isBooleanTrue($.cookie('promptedForAlternateId')) || SVUBase.isBooleanTrue($.cookie('promptedForAlternateIdNotAgain'))
};

UserHelper.canEditAlternateId = function(){
  switch (SVUMaster.usersThatCanUpdateAltId) {
    case 'customers':
      return !UserHelper.isAssociateLogin()
    case 'associates':
      return UserHelper.isAssociateLogin()
    default:
      return true;
  }
};

UserHelper.hasAlternateId = function(){
  return SVUBase.isBooleanTrue($.cookie('hasAlternateId'));
};

UserHelper.needsAlternateIdInformation = function(){
  return SiteConfigHelper.hasAlternateIdProgram() && !UserHelper.hasBeenPromptedForAlternateId() && UserHelper.isLoggedIn() && !UserHelper.hasAlternateId() && UserHelper.canEditAlternateId();
};

UserHelper.needsStoreSet = function(){
    return (!$.cookie('anonSetStore') && !$.cookie('localStoreCookie') && !SVUMaster.singleStoreEntity);
};

UserHelper.needsLoyaltyProgramPrompt = function(){
    var shouldShow = false;
    if(SiteConfigHelper.hasLoyaltyProgram()){
        if(SVUMaster.loyaltyProgramUsers === "associates"){
            shouldShow = UserHelper.isAssociateLogin();
        } else if(SVUMaster.loyaltyProgramUsers === "allusers"){
            shouldShow = true;
        }
    }
    return shouldShow;
};

UserHelper.setPromptedForAlternateId = function(value){
    $.cookie('promptedForAlternateId', value, {
        path: '/'
    });
};

UserHelper.setPromptedForAlternateIdNotAgain = function(value){
    $.cookie('promptedForAlternateIdNotAgain', value, {
				expires: 365,
        path: '/'
    });
};

// handles new social signup account, and adds coupon through social signup if necessary
UserHelper.handleSocialSignup = function(coupon){
    if (UserHelper.isSocialSignup()) {
		if (!SVUMaster.singleStoreEntity) {
			SimpleSignup.app = new SimpleSignup.SelectStore();
		} else if (UserHelper.needsLoyaltyProgramPrompt()) {
			SimpleSignup.app = new SimpleSignup.RewardCardConfirm();
        } else if (UserHelper.needsAlternateIdInformation()){
            SimpleSignup.app = SVUSignup.getAlternateIdPathApp({});
		} else {
			SimpleSignup.app = new SimpleSignup.Welcome();
		}
        
        
        if(SimpleSignup.app){
            if(coupon){
                SimpleSignup.app.data.couponClicked = coupon;
            }
            SimpleSignup.app.init();
        } 

        $.removeCookie('social-signup', { path: '/' });
		$.removeCookie('social-email', { path: '/'});

        // no modal so add manually
        if(coupon && !SimpleSignup.app){
            CouponHelper.addCouponClicked(coupon);
        }
	}
};

UserHelper.handleSocialSignin = function(coupon){
  if(UserHelper.isNewSocialSignin()){
    if(UserHelper.needsAlternateIdInformation()){
        SimpleSignup.app = SVUSignup.getAlternateIdPathApp({});
    }

    if(SimpleSignup.app){
        if(coupon){
            SimpleSignup.app.data.couponClicked = coupon;
        }
        SimpleSignup.app.init();
    }

    $.removeCookie('social-new-login', { path: '/'});

    // no modal, so need to handle the addition manually
    if(coupon){
        CouponHelper.couponAddToCard(coupon);
    }
  } 
}

UserHelper.handleFacebookStatus = function(fbStatus){
    
    if (!UserHelper.isLoggedIn()){
        if (fbStatus.status === 'connected') {
            FB.api('/me', {fields: SVUMaster.fbCurrentUserScope}, function(fbResponse) {
                var profile = {
                    firstName: fbResponse.first_name,
                    lastName: fbResponse.last_name,
                    email: fbResponse.email
                };
//            FB.api('/me', function(fbResponse) {
//                console.log(fbResponse);
                CustomerInformation.createCustomer(CustomerInformation.ACCOUNT_FACEBOOK, FB.getUserID(), FB.getAccessToken(), profile)
                .then(function(createSucc){
                    Granite.csrf.refreshToken();
                    $.cookie("social-signup", "true", {
                        expires: 30,
                        path: '/'
                    });
                    $.cookie("social-login", "true", {
                        expires: 30,
                        path: '/'
                    });
                    FirebaseHelper.authorize(function(){
                        window.location.reload();
                    });
                }, function(createFail){
                    if(createFail && createFail.message && createFail.message.indexOf("in use") > -1){
                        CustomerInformation.login(CustomerInformation.ACCOUNT_FACEBOOK, FB.getUserID(), FB.getAccessToken())
                        .then(function(loginSucc){
                            Granite.csrf.refreshToken();
                            $.cookie("social-login", "true", {
                                expires: 30,
                                path: '/'
                            });
                            $.cookie("social-new-login", "true", {
                                expires: 30,
                                path: '/'
                            })
                            CustomerInformation.updateProfile({
                                firstName: fbResponse.first_name,
                                lastName: fbResponse.last_name,
                                email: fbResponse.email
                            }).then(function(profileUpdateSucc){
                                FirebaseHelper.authorize(function(){
                                    window.location.reload();
                                });
                            },function(profileUpdateFail){
                                FirebaseHelper.authorize(function(){
                                    window.location.reload();
                                });
                            });
                        }, function(loginFail){
                            console.log(loginFail);
                        })
                    } else {
                        // different error from create customer
                    }
                });
            });
        } else {
            // not logged in
        }
    }
}

var WishabiHelper = WishabiHelper || {};

WishabiHelper.deleteShoppingListItem = function (itemName, itemId, item) {
  if (FirebaseHelper.isTurnedOn()) {
    var controllerElement = document.querySelector('.shopping-list');
    var $controllerScope = angular.element(controllerElement).scope();
    $controllerScope.$apply(function () {
      FirebaseHelper.removeItem(FirebaseHelper.getItemKeyFromId(itemId));
    })
  } 
};

WishabiHelper.addToList = function (item, wishabiShoppingList) {
  if (item.name && FirebaseHelper.isTurnedOn()) {
    FirebaseHelper.executeWhenReady(function(error){
      if(!error){
        var controllerElement = document.querySelector('.shopping-list');
        var $controllerScope = angular.element(controllerElement).scope();

        FirebaseHelper.addWeeklyAdItem(item, function (err) {
          if (err) {
            alert(
                'Sorry, An error has occurred while add an item to your shopping list.');
          } else {
            $controllerScope.$apply(function () {
              ShoppingListHelper.refreshShoppingListManager(
                  FirebaseHelper.currentListItems);
              if (wishabiShoppingList) {
                wishabiShoppingList.addItem(item.itemId);
              }
            });
          }
        });
      }
    }) 
  }
};

WishabiHelper.addToCard = function (item, shoppingList) {
  if (item && item.sku) {
    var _arr = item.validTo.split('-').splice(1, 2);
    _arr.push(item.validTo.split('-').shift());
    var cid = item.sku.split('cpn')[1] + _arr.join('');

    $.ajax({
      type: 'POST',
      cache: false,
      url: '/services/soap/coupon/coupons',
      dataType: 'json',
      data: {
        couponId: cid
      },
      success: function (data) {
        if (data.actionSucceeded) {
          WishabiHelper.addToList(item, shoppingList);
        } else {
          alert(
              'We\'re sorry, there was an error adding your coupon to your account.');
        }
      },
      error: function (jqXHR, textStatus, errorThrown) {
        alert(
            "An error has occurred while trying to add this coupon to your account.");
      }
    });
  } else {
    WishabiHelper.addToList(item, shoppingList);
  }
};

var SiteConfigHelper = SiteConfigHelper || {};

SiteConfigHelper.hasLoyaltyProgram = function(){
    return SVUMaster.loyaltyProgramType !== "none";
}

SiteConfigHelper.hasAlternateIdProgram = function(){
  return SVUMaster.alternateIdType !== 'none'
}

var GMaps = GMaps || {};
var google = google || null;
GMaps.geocoder = null;

GMaps.loadGMaps = function(apiKey, bannerName, callback) {
    if(!google || !google.maps){
        var channel = bannerName.replace(/\s+/g, '-').replace(/[^\w^-]/g, '').toLowerCase();
        $.getScript(location.protocol + "//maps.googleapis.com/maps/api/js?v=3&client=" + apiKey +  "&channel=" + channel + "&sensor=false")
        .done(function(script, textStatus){
            if(callback){
                if(google && google.maps){
                    callback();
                } else {
                    setTimeout(callback, 1500); // legacy support, apparently google maps was rarely initializing a little too slowly
                }
            }
        });
    } else if(callback){
        callback()
    } else {
        // do nothing
    }
}

GMaps.addMarker = function(latLng, map, infoWindowContent, icon, title, label) {
    var markerOptions = {
        position: latLng,
        map: map
    }
    
    if(icon){
        markerOptions.icon = icon;
    }
    if(title){
        markerOptions.title = title;
    }
    if(label){
        markerOptions.label = label;
    }
    
    var marker = new google.maps.Marker(markerOptions);

    if(infoWindowContent){
        var infoWindow = new google.maps.InfoWindow({ content: infoWindowContent });
        marker.addListener("click", function() {
            infoWindow.open(map, marker);
        });
    }
    
    return marker;
};

GMaps.getIcon = function(backgroundColor, textColor){
    return {
        path: 'M 0,0 C -2,-20 -10,-22 -10,-30 A 10,10 0 1,1 10,-30 C 10,-22 2,-20 0,0 z',
        fillColor: backgroundColor,
        fillOpacity: 1,
        strokeColor: textColor,
        strokeWeight: 1,
        scale: 1,
        labelOrigin: new google.maps.Point(0,-28),
    };
}

GMaps.geocode = function(address, callback){
    var geocodedResults;
    GMaps.geocoder = GMaps.geocoder || new google.maps.Geocoder();
    var geocoderOptions = {
        region: 'US',
        address: address + ", US"
    };
    GMaps.geocoder.geocode(geocoderOptions, function (results, status) {
        if (status == 'OK') {
            geocodedResults = results;
        }
        callback(geocodedResults);
    });
};

GMaps.geocodeSimple = function(address, callback){
    GMaps.geocode(address, function(results){
        var latLng;
        if(results && results.length){
            latLng = results[0].geometry.location;
        }
        callback(latLng);
    });
};
var PixleeHelper = PixleeHelper || {};

PixleeHelper.isLoading = false;
PixleeHelper.READY_EVENT = "pixlee-ready";

PixleeHelper.init = function(){
    // only init Pixlee once or it won't work correctly
    if(!window.Pixlee && !PixleeHelper.isLoading){
        PixleeHelper.isLoading = true;
        // called once the script loads and executes
        window.PixleeAsyncInit = function(){
            Pixlee.init({apiKey: SVUMaster.pixleeApiKey});
            PixleeHelper.isLoading = false;
            $(document).trigger(PixleeHelper.READY_EVENT);
        }
        // load the script async, when it finishes loading/executing it calls window.PixleeAsyncInit
        $.getScript(location.protocol + "//assets.pixlee.com/assets/pixlee_widget_1_0_0.js").done(function(script, textStatus){})
    } else if(!PixleeHelper.isLoading) {
        $(document).trigger(PixleeHelper.READY_EVENT);
    }
}
var ModalHelper = UserHelper || {};

ModalHelper.trackLastLinkClicked = function(e) {
	var lastClickedElement;
	var lastClickedClass;
	var $currentEvent = $(e.target);
	// Returns ALL ancestor (parent) elements of the triggered event.
	var parents = $currentEvent.parents().toArray().reverse();
	var newSelector = "";
	// Loop through all parents of element triggered.
	// Skip first html event
	for(var i = 1; i < parents.length; i++){
		// Returns the next current parent.
		var currentParent = $(parents[i]);
		var classList = currentParent.prop("classList");
		for (var j = 0; j < classList.length; j++) {
			newSelector += '.' + classList[j];
		}
		if (classList.length) {
			newSelector += ' ';	
		}
	}
	if ($currentEvent[0].className) {
		var replacedCurrent = $currentEvent[0].className.replace(/ /g, '.');
		newSelector += ("." + replacedCurrent);
	}
	sessionStorage.setItem("MODAL_LINK_CLICKED", newSelector);	
}

ModalHelper.trapFocus = function() {
	// Note: escape key is already coded in simplesignup-1-master.js
	var KEYCODE_TAB = 9;
	// Find all focusable elements in the modal and place in array.
	var focusableEls = document.querySelectorAll('\
		.ss-container a[href], \
		.ss-container area, \
		.ss-container input, \
		.ss-container select, \
		.ss-container textarea, \
		.ss-container button \
	');
	focusableEls = Array.prototype.slice.call(focusableEls);
	
	var firstFocusableEl = focusableEls[0];
	var lastFocusableEl = focusableEls[ focusableEls.length - 1 ];
	var jumpToClose = $('.jump-to-close');

	document.addEventListener('keydown', function(e) {
        var isTabPressed = (e.key === 'Tab' || e.keyCode === KEYCODE_TAB);

        if (!isTabPressed) { 
            return; 
        }
		
		// This is for a hidden element that will jump the focus to the close button.
		jumpToClose.focusin(function() {
			firstFocusableEl.focus();
            e.preventDefault();
		});

        if ( e.shiftKey ) /* shift + tab */ {
            if (document.activeElement === firstFocusableEl) {
                lastFocusableEl.focus();
                e.preventDefault();
            }
        } else /* tab */ {
            if (document.activeElement === lastFocusableEl) {
                firstFocusableEl.focus();
                e.preventDefault();
            }
        } 

    });
	
	// Needed to give the html of modal time to build.
	setTimeout(function(){
		$(firstFocusableEl).focus();	
	}, 500)
		
};

ModalHelper.focusLastLinkClicked = function() {
	var selectedLink = sessionStorage.getItem("MODAL_LINK_CLICKED");
	// Needed to give the html of page time to build.
	setTimeout(function() {
		if(selectedLink && $(selectedLink).length) {	
			$(selectedLink).focus();	
		}
	}, 1000)
	sessionStorage.removeItem("MODAL_LINK_CLICKED");
};

/*
1 Markup the Dialog and Modal Appropriately
2 On Modal Open, Set Focus
3 While Open, Prevent Mouse Clicks Outside the Dialog
4 While Open, Prevent Tabbing to Outside the Dialog
5 On Modal Close, Return Focus to the Last Focused Element
6 Allow the ESC Key to Close the Modal
*/
//var ua = window.navigator.userAgent;
//var trident = ua.indexOf('Trident/'); // IE 11
//var edge = ua.indexOf('Edge/'); // IE 12
//var is_safari = ua.indexOf("Safari"); // Safari
//if (trident > 0 || edge > 0 || is_safari > -1) {
//	//console.log('IE 11 or above');
//	$(document).ready(function () {
//		$(".has-submenu a").on("focus", function (e) {
//			e.preventDefault();
//			$(this).parent().addClass("active-mainmenu");
//			$(".active-submenu li").removeClass("active-mainmenu");
//			$(this).siblings(".sub-menu").addClass("active-submenu");
//			var lastLink = $(".active-submenu li a").last();
//			$(lastLink).on("focus", function (e) {
//				$(lastLink).focusout(function() {
//					$(".has-submenu.active-mainmenu").removeClass("active-mainmenu");
//					$(".sub-menu").removeClass("active-submenu");
//				});
//			});
//			$(document).on("click", function () {
//				$(".has-submenu.active-mainmenu").removeClass("active-mainmenu");
//				$(".sub-menu").removeClass("active-submenu");
//			})
//		});
//	});
//}
// JS for SVU account-based popup modals and pages.  OOP app that must be started by calling the correct constructor for each page.  Object used should be "SimpleSignup.app" as google maps api requires a set callback that doesn't really work with OOP principles... bizzarely.

// at this point I would be remiss to not bring up the fact that this application is a massive spiderweb of functionality that are being called/used by a bunch of different states processes usually by calling constructors with varying key/values in the options object, but some times state is inferred by the updated core prototype 'data' object, and some times by cookies!  A lot times state is "caught" by this.closeApp() as well so reference that if behavior of this app is acting unexpectedly. So have fun with that.  All invocations/event handlers for this app are in this file, with the exceptions of wishabi.jsp and couponsearchresults.jsp, so look there if things change.  In hindsight using something like backbone through Backbone.model to hold state of the app would likely work better but there's about a million possible states that need to be invoked in different ways so I'm not sure if there's really a better way to do this.  'Whole site needs to be redone anyways..  - Chris O 2/2015

// Classes to be extended by pages/modals

var SimpleSignup = SimpleSignup || {};  // global namespace.  All "pages" are constructors.

SimpleSignup.Core = function () {};

var SVUSignup = SVUSignup || {};

SVUSignup.getAlternateIdPathApp = function(options){
    if(UserHelper.needsAlternateIdInformation()){
      if(SVUMaster.alternateIdType === 'phone'){
          SimpleSignup.app = new SimpleSignup.PhoneNumber(options);
      } else if (SVUMaster.alternateIdType === 'cardless'){
          SimpleSignup.app = new SimpleSignup.AlternateId(options);
      } else {
          SimpleSignup.app = null;
      }
      return SimpleSignup.app;
    } else {
      return null;
    }
    
};

SVUSignup.navigateAlternateIdPathExistingWindow = function(self, options, callback){
    if(SVUMaster.alternateIdType === 'phone'){
        self.navigateToPage('PhoneNumber', options);
    } else if (SVUMaster.alternateIdType === 'cardless'){
        self.navigateToPage('AlternateId', options);
    } else {
        self.closeApp();
    }
    if(callback){
        callback(self);
    }
}

SimpleSignup.Core.prototype.coreInit = function (pathToTemplate, templateConfig, callback) {
	var self = this;
    self.data = self.data || {};
    if(!self.data.isModalOpen){
        templateConfig.loadingImagePath = SVUMaster.platformAssetsPath + "/common-icons/site/loaders/ajax-loader.gif";
        _.templateSettings.variable = 'ssTemplate';
        $('div.ss-container').css("display","flex");
        // for print styles, hide the items behind the modal when the modal is open, remove when modal closes
        $('.page_wrapper').addClass("behind-modal");
        //remove the overflow from modal behind so the page does not scroll
        $('.page_wrapper').css("overflow-y","hidden");
        $.ajax({
            url: SVUConstants.PARTIALS_DIR + 'simple-signup/' + pathToTemplate,
            dataType: 'text',
            success: function (data) {
                var renderedTemplate = _.template(data);

                $('div.ss-container').append(renderedTemplate(templateConfig));

                SimpleSignup.Core.prototype.$elem = $('div.ss-inner-container').not('.ss-page-inner-container');
				
                setTimeout(function () {
                    self.$elem.fadeIn(200, function () {
						ModalHelper.trapFocus();
                        callback();
                    });
                }, 50);

                self.$elem.on('click', 'a.ss-close-button', function(event) {
                    event.preventDefault();
                    self.closeApp();
                });

                self.$elem.parent().parent().on('keydown', function(event) {
                    if (event.keyCode === 27) {  // escape key also closes app
                        self.closeApp();
                    }
                });

                // so this ridiculous piece of code is due to the fact that in IE10 only, bluring (including toggling its type) out of password fields "cuts off" the input of that field.  See http://stackoverflow.com/questions/19291044/ie-10-cuts-off-text-in-text-box-after-100-px.

                if (Function('/*@cc_on return /^10/.test(@_jscript_version) @*/')()) { // super fun way of detecting IE10 UA only.  Done this way because uglification would strip comments.  JSHint no likey.
                    self.setIE10PasswordHandlers();
                }

                Granite.csrf.refreshToken();
            }
        });
        self.data.isModalOpen = true;
        $('div.ss-overlay').fadeIn(200);
    }
    
    

};

SimpleSignup.Core.prototype.setIE10PasswordHandlers = function () {
	var self = this;
	this.$elem.on('blur', 'input[type="password"]', function(event) {
		var $this = $(this);
		setTimeout(function () {
			$this.val($this.val());
		}, 10);
	});

	this.$elem.on('click', 'input.ss-toggle-pass', function(event) {
		var $password = self.$elem.find('input.ss-password-login-input');
		setTimeout(function () {
			if ($password.attr('type') === 'password') {
				if ($password.val()) {
					$password.val($password.val());
				}
			}
		}, 10);
	});
};


SimpleSignup.Core.prototype.addCoupon = function(coupon, shoppingList) {
    if(this.data.shouldReload){
    	window.location.reload();
    } else if(UserHelper.isLoggedIn()) {
        if (coupon.svuType === CouponHelper.TYPES.DIGITAL) {
            CouponHelper.couponAddToCard(coupon);
        } else if(coupon.svuType === CouponHelper.TYPES.WISHABI) {
            WishabiHelper.addToCard(coupon, shoppingList);
        } else {
            // do nothing
        }
    } else {
        // do nothing
    }
    this.data.couponClicked = undefined;
}

SimpleSignup.Core.prototype.closeApp = function () {
	if (this.data.shouldReload && !this.data.couponClicked) {
		window.location.reload();
	} else if (this.data.needsStoreSet) {
		this.data.needsStoreSet = false;
		this.navigateToPage('SelectStore', {shouldCloseModal: true});
	} else if (this.data.couponClicked){
        this.addCoupon(this.data.couponClicked, this.data.shoppingList);
        $('div.ss-container').fadeOut(function () {
            $('div.ss-overlay').hide();
        });
        $('.page_wrapper').css("overflow-y","auto");
        this.data.cardConfirm = undefined;
        this.data.myAccountCardStatus = undefined;
        this.closeModal();
    }
    else {
        $('div.ss-container').fadeOut(function () {
            $('div.ss-overlay').hide();
        });
        $('.page_wrapper').css("overflow-y","auto");
        this.data.cardConfirm = undefined;
        this.data.myAccountCardStatus = undefined;
        this.closeModal();
    }
};

// this object holds state data between modals and is changed/added to at various points in this application.  Any changes to this object will persist until page reloads.  These defaults aren't in use/necessary of course but useful for debugging.

SimpleSignup.Core.prototype.data = {
	userEmail: "<user's email>",
	rewardsCardNumber: 0,
	userInfo: {
		userFirstName: "<user's first name>",
		userLastName: "<user's name>",
		userAddress1: "<user's address 1>",
		userCity: "<user's city>",
		userState: "<user's state>",
		userZip: "<user's zip>",
		userHomePhone1: "<user's home phone 1>",
		userHomePhone2: "<user's home phone 2>",
		userHomePhone3: "<user's home phone 3>",
//		userMobilePhone1: "<user's mobile phone 1>",
//		userMobilePhone2: "<user's mobile phone 2>",
//		userMobilePhone3: "<user's mobile phone 3>",
		userCardlessID1: "<user's card-less ID 1>",
		userCardlessID2: "<user's card-less ID 2>"
	}
};

SimpleSignup.Core.prototype.closeModal = function (cb) {
	var self = this;
    self.data.isModalOpen = false;
	$('div.ss-overlay').off().parent().animate({top: '0px'}, 400);
	$(self.$elem).each(function( index, el) {
		var $el = $(el);
		if (!$el.parent().parent().hasClass('ss-page-container')) {
			$el.fadeOut(200, function () {
				$el.remove();
				if (cb) {
					cb();
				}
			});
		}
	});
    // for print styles, hide the items behind the modal when the modal is open, remove when modal closes
    $('.page_wrapper').removeClass("behind-modal");
	// If the modal does NOT reload the page.
	if(!this.data.shouldReload) {
	   ModalHelper.focusLastLinkClicked();
	}
};

SimpleSignup.Core.prototype.navigateToPage = function (page, options) {
	options = options || {};
	var cb = function () {
		SimpleSignup.app = new SimpleSignup[page](options);
		SimpleSignup.app.init();
	};
	this.closeModal(cb);
};

// General validation class

SimpleSignup.Validation = function () {
	var self = this;
    
	this.showAjaxError = function (errorMessage, elem, promise) {
		self.$elem.find('div.ss-entry-inline-error').fadeIn().find(elem).html(errorMessage)[0].focus();
		if (promise) {  // not sure if this applies any more
			promise.resolve();
		}
	};
};

SimpleSignup.Validation.prototype = new SimpleSignup.Core();

SimpleSignup.Password = function () {
	var self = this;

	this.isPasswordLongEnough = false;

	this.isPasswordCharactersCorrect = false;

	this.addEmailEventHandlers = function () {
		// toggling if password is visible to the user.
		self.$elem.on('change', 'input.ss-toggle-pass', function() {
			var passwordType = self.$elem.find('input.ss-password-input').attr('type') === 'text' ? 'password' : 'text';
			self.$elem.find('input.ss-password-input').attr('type', passwordType);
		});
	};

	this.addPasswordEventHandlers = function () {

		var testPasswordValidation = function (val) {
			var passwordRegex = /^[\w&_.@]+$/i;
			if (passwordRegex.test(val)) {
				self.isPasswordCharactersCorrect = true;
				self.$elem.find('li.ss-password-validate-types').removeClass('ss-password-invalid').addClass('ss-password-valid');
			} else {
				self.isPasswordCharactersCorrect = false;
				self.$elem.find('li.ss-password-validate-types').removeClass('ss-password-valid').addClass('ss-password-invalid');
			}
			if (val.length > 5) {
				self.isPasswordLongEnough = true;
				self.$elem.find('li.ss-password-validate-characters').removeClass('ss-password-invalid').addClass('ss-password-valid');
			} else {
				self.isPasswordLongEnough = false;
				self.$elem.find('li.ss-password-validate-characters').removeClass('ss-password-valid').addClass('ss-password-invalid');
			}
		};

		var hidePasswordPopup = function () {
			self.$elem.find('div.ss-password-popup').hide().removeClass('ss-password-popup-t');
		};

		self.$elem.on('keyup', 'input.ss-signup-password-input', function(e) {
			var $this = $(this);

			if (!$.trim($this.val())) {
				hidePasswordPopup();
			}
			
			if (e.which === 32) {
				$this.next().stop(true, true).fadeIn().addClass('ss-password-popup-t');
               	self.isPasswordCharactersCorrect = false;
				self.$elem.find('li.ss-password-validate-types').removeClass('ss-password-valid').addClass('ss-password-invalid');
            } else {
                testPasswordValidation($this.val());
            }

			if (!$this.next().hasClass('ss-password-popup-t') && $.trim($this.val()) && (!self.isPasswordLongEnough || !self.isPasswordCharactersCorrect)) {
				$this.next().stop(true, true).fadeIn().addClass('ss-password-popup-t');
			}

			if (self.isPasswordLongEnough && self.isPasswordCharactersCorrect) {
				setTimeout(function () {
					if (self.isPasswordLongEnough && self.isPasswordCharactersCorrect) {
						$this.next().removeClass('ss-password-popup-t').fadeOut();
					}
				}, 500);
			}
		});

		self.$elem.on('blur', 'input.ss-signup-password-input', function() {
			hidePasswordPopup();
		});
	};

};

SimpleSignup.Password.prototype = new SimpleSignup.Validation();

// Userinfo

SimpleSignup.UserInfo = function () {
};

SimpleSignup.UserInfo.prototype = new SimpleSignup.Validation();

jQuery(document).ready(function() {
	
	$('body').on('click', 'a[href$="login.html"], a[href$="sign-in.html"]', function(e) {
		e.preventDefault();
		ModalHelper.trackLastLinkClicked(e);
 		SimpleSignup.app = new SimpleSignup.Signin();
 		SimpleSignup.app.data.shouldReload = true;
 		SimpleSignup.app.init();
	});

	$('body').on('click', 'a[href$="sign-up.html"]', function(e) {
		e.preventDefault();
		ModalHelper.trackLastLinkClicked(e);
		SimpleSignup.app = new SimpleSignup.Signup();
		SimpleSignup.app.data.shouldReload = true;
		SimpleSignup.app.init();
	});

	$('body').on('click', 'a.ss-associates-link', function(e) {
		e.preventDefault();
		ModalHelper.trackLastLinkClicked(e);
        if(!UserHelper.isLoggedIn()){
			SimpleSignup.app = new SimpleSignup.Signup();
            SimpleSignup.app.data.shouldReload = true;
			SimpleSignup.app.init();
		}
	});

	// page based

	if ($('div.ss-page-resetpassword').length) {
		SimpleSignup.resetapp = new SimpleSignup.ResetPassword();
		SimpleSignup.resetapp.init();
	}

	// my account page

	//TODO: remove these from old banners at some point
	$('body').on('click', 'a.ss-myaccount-editcommprefs', function(e) {
		e.preventDefault();
		ModalHelper.trackLastLinkClicked(e);
		SimpleSignup.app = new SimpleSignup.UpdateCommunicationPreferences();
		SimpleSignup.app.init();
	});

	$('body').on('click', 'a.ss-myaccount-editcommprefs-associate', function(e) {
		e.preventDefault();
		ModalHelper.trackLastLinkClicked(e);
		SimpleSignup.app = new SimpleSignup.UpdateCommunicationPreferences();
		SimpleSignup.app.init();
	});

	$('body').on('click', 'a.ss-myaccount-changepassword', function(e) {
		e.preventDefault();
		ModalHelper.trackLastLinkClicked(e);
		SimpleSignup.app = new SimpleSignup.UpdatePassword();
		SimpleSignup.app.init();
	});

	$('body').on('click', 'a.ss-add-cardlessid', function(e){
		e.preventDefault();
		ModalHelper.trackLastLinkClicked(e);
        SimpleSignup.app = new SimpleSignup.AlternateId({isMyAccount: true, isManualSelection: true});
        SimpleSignup.app.init();
	});

	$('body').on('click', 'a.ss-myaccount-editcontactinfo', function(e) {
		e.preventDefault();
		ModalHelper.trackLastLinkClicked(e);
		SimpleSignup.app = new SimpleSignup.ContactInfo({isMyAccount: true});
		SimpleSignup.app.init();
	});

    $('body').on('click', 'a.ss-myaccount-editphonenumber',function(e){
        e.preventDefault();
		ModalHelper.trackLastLinkClicked(e);
        SimpleSignup.app = new SimpleSignup.PhoneNumber({isMyAccount: true, isManualSelection: true});
        SimpleSignup.app.init();
    })

	$('body').on('click', 'a.ss-remove-card', function(e) {
		e.preventDefault();
		ModalHelper.trackLastLinkClicked(e);
		SimpleSignup.app = new SimpleSignup.RemoveCard();
		SimpleSignup.app.init();
	});

	$('body').on('click', 'a.ss-create-new-card', function(e) {
		e.preventDefault();
		ModalHelper.trackLastLinkClicked(e);
		SimpleSignup.app = new SimpleSignup.ContactInfo({isConfirm: true, isMyAccount: true, isMyAccountNewCard: true, updateCustomer: true});
		SimpleSignup.app.data.myAccountCardStatus = CustomerInformation.LOYALTY_CARD_PREFERENCE_GETONE;
		SimpleSignup.app.init();
	});

	$('body').on('click', 'a.ss-add-existing-card', function(e) {
		e.preventDefault();
		ModalHelper.trackLastLinkClicked(e);
		SimpleSignup.app = new SimpleSignup.AddRewardsCard({isMyAccount: true, isLinkingAccount: true, isMyAccountExistingCard: true});
		SimpleSignup.app.init();
	});

	$('body').on('click', 'a.ss-update-store-myaccount', function(e) {
		e.preventDefault();
		ModalHelper.trackLastLinkClicked(e);
		SimpleSignup.app = new SimpleSignup.SelectStore({isManuallySelecting: true, isMyAccount: true});
		SimpleSignup.app.init();
	});

	$('body').on('click', 'a.ss-link-associate-card', function(e) {
		e.preventDefault();
		ModalHelper.trackLastLinkClicked(e);
		SimpleSignup.app = new SimpleSignup.AddRewardsCard({isMyAccount: true});
		SimpleSignup.app.init();
	});

	// myaccount noncarded

	// pops up change store modal for breadcrumb thingy change button and coupon hard link.

	$('body').on('click', 'div#store-name > span > a:first-child', function(e) {
		e.preventDefault();
		ModalHelper.trackLastLinkClicked(e);
		// Comment out for testing
		SimpleSignup.app = new SimpleSignup.SelectStore({isManuallySelecting: true});
		// Uncomment for testing.
		//SimpleSignup.app = new SimpleSignup.RewardCardConfirm({isManuallySelecting: true});
		SimpleSignup.app.init();
        /*  For testing modal windows by clicking the change link.  ------------------
            FUNCTION VAR                            FILE NAME
            ---------------------------------------------------------------------------
            AlternateId                         =   alternateid-template.js
            CongratsAdded                       =   congratsadded-template.js
            CongratsNotAdded                    =   congratsnotadded-template.js
            ContactInfo                         =   contactinfo-template.js
            LegalTerms                          =   couponlegalterms-template.js
            PhoneNumber                         =   editphone-template.js
            ForgotPassword                      =   forgotpassword-template.js
            AddRewardsCard                      =   linkaccounts-template.js
            RemoveCard                          =   myaccount-removecard-template.js
            UpdateCommunicationPreferences      =   myaccount-updatecommunicationpreferences-template.js
            UpdatePassword     	 				=   myaccount-updatepassword-template.js
            RewardCardConfirm                   =   rewardcardconfirm-template.js
            SelectStore                         =   selectstore-template.js
            Signin                              =   signin-template.js
            Signup                              =   signup-template.js
            SimpleMessage                       =   simple-message.js
            SocialLoginWait                     =   social-login-wait-template.js
            Welcome                             =   welcome-template.js
        */
	});

	//coupon legal terms
	//
	$('#ecoupon-list').on('click', 'a.legalTerms', function(e) {
		e.preventDefault();
		var target = $(e.target);
		var coupon = target.closest('.coupon-outer');

		var couponOptions = {};

		couponOptions.termsUrl = target.data('couponinfo');
		couponOptions.couponImg = target.data('couponimg');
		couponOptions.couponName = coupon.find('.coupon-name').html();
		couponOptions.couponDescription = coupon.find('.coupon-description').html();
		couponOptions.couponDate = coupon.find('.coupon-date').html();

		SimpleSignup.app = new SimpleSignup.LegalTerms(couponOptions);
        SimpleSignup.app.init();
	});


	// removes some silly base browser functionality.

	$('body').on('dragstart', 'div.ss-container', function () {
		return false;
	});
});

// pages/modals for noncarded banners, no classes in this file

// Sign Up 01

SimpleSignup.Signup = function (options) {
  var self = this;
  options = options || {};

  this.init = function () {
    var afterMarkupLoadedCallback = function () {
      self.addEventHandlers();
      self.addEmailEventHandlers();
      self.addPasswordEventHandlers();
    };
    this.coreInit('signup-template.js', options, afterMarkupLoadedCallback);
  };

  this.addEventHandlers = function () {
    this.$elem.on('click', 'button.ss-submit-button', function (event) {
      event.preventDefault();
      if (!FormHelper.isDisabled(event.target)) {
        if (self.$elem.find('div.ss-entry-inline-error').is(':visible')) {
          self.$elem.find('div.ss-entry-inline-error').fadeOut(200);
        }
        self.createAccountSubmit();
      }
    });

    this.$elem.on('click', 'a.ss-facebook-link', function (event) {
      event.preventDefault();
      FB.login(UserHelper.handleFacebookStatus, {scope: SVUMaster.fbPermissionsScope, return_scopes: true});
      self.navigateToPage('SocialLoginWait', {isSignup: true});
    });

    this.$elem.on('click', 'p.ss-have-account-prompt > a', function (event) {
      event.preventDefault();
      self.navigateToPage('Signin');
    });
  };

  this.createAccountSubmit = function () {

    var username = this.$elem.find('input.ss-email-input').val();
    var password = this.$elem.find('input.ss-password-input').val();

    this.$elem.find('div.ss-password-popup').hide();
    this.$elem.find('button.ss-submit-button').hide();
    this.$elem.find('div.ss-loading-container').fadeIn(100);

    var profile = {
      "email": username
    }

    var displaySignUpError = function (data) {
      // Error
      var formattedError = '<span>Whoops!</span> This looks like an invalid email address.';
      if (data.message) {
        formattedError = data.message;
      }

      self.$elem.find('div.ss-loading-container').hide();
      self.$elem.find('button.ss-submit-button').show();
      self.showAjaxError(formattedError, 'p');
    }

    var handlePostSignup = function (accountData) {
      //GA for user sign up
      if (typeof (dataLayer) !== "undefined") {
        dataLayer.push({
          'userAccountType': 'sign-up'
        });
      }

      if (UserHelper.needsStoreSet()) {
        self.data.needsStoreSet = true;
      }

      self.data.rewardsCardNumber = accountData.account.digitalId;
      self.data.userEmail = username;

      // todo:
      // shopping list tools doesn't use a standard API call,
      // so to force this data to update we have to refresh the page.
      // checking by looking at angular root scope for shoppinglisttools
      var angularBaseScopeOptions = angular.element(
          '.angular-base').scope().options;
      if (angularBaseScopeOptions
          && angularBaseScopeOptions.shoppingListTools) {
        self.data.shouldReload = true;
      }

      PageHelper.loginWidgetAjax();

      if (!SVUMaster.singleStoreEntity) {
        self.navigateToPage('SelectStore');
      } else if (UserHelper.needsLoyaltyProgramPrompt()) {
        self.navigateToPage('RewardCardConfirm');
      } else if (UserHelper.needsAlternateIdInformation()) {
        SVUSignup.navigateAlternateIdPathExistingWindow(self, options);
      } else {
        self.navigateToPage("Welcome");
      }
    }

    // flow begins
    CustomerInformation.createCustomer(CustomerInformation.ACCOUNT_NATIVE,
        username, password, profile).then(function (accountData) {
      Granite.csrf.refreshToken();
      CustomerInformation.updateProfile(
          {storeId: $.cookie('localStoreCookie')}).then(function (resData) {
        FirebaseHelper.authorize(function () {
          handlePostSignup(accountData);
        });
      }, function (failRes) {
        FirebaseHelper.authorize(function () {
          handlePostSignup(accountData);
        });
      });
    }, displaySignUpError);
  };
};

SimpleSignup.Signup.prototype = new SimpleSignup.Password();

// My store 02

SimpleSignup.SelectStore = function (options) {
  var self = this;
  options = options || {};

  this.init = function () {
    var afterMarkupLoadedCallback = function () {
      self.data.map = null;
      self.data.mapMarker = null;
      self.addEventHandlers();

      self.data.needsStoreSet = false;
    };
    this.coreInit('selectstore-template.js', options,
        afterMarkupLoadedCallback);
  };

  this.mapLoaded = function () {
    // intentionally blank otherwise google maps js cannot be async loaded.  Requires that app object is 'SimpleSignup.app' because why would you want to have more a non-harded coded object name in an OOP app?  Very google.  Much logic.  Wow.
  };

  this.addEventHandlers = function () {
    this.$elem.on('submit', 'div.ss-store-search-input-container form',
        function (event) {
          event.preventDefault();
          if (!FormHelper.isDisabled(event.target)) {
            if (self.$elem.find('div.ss-entry-inline-error').is(':visible')) {
              self.$elem.find('div.ss-entry-inline-error').fadeOut(200);
            }
            self.retrieveStoreInfo.call(this);
          }
        });

    this.$elem.on('click',
        'section.ss-map-info-container button.ss-submit-button',
        function (event) {
          event.preventDefault();
          if (self.$elem.find('div.ss-entry-inline-error').is(':visible')) {
            self.$elem.find('div.ss-entry-inline-error').fadeOut(200);
          }
          self.submitSelectedStore();
        });
  };

  this.addSelectStoreEventHandlers = function () {
    this.$elem.on('click',
        'div#ss-store-list-container > ul > li:not("li.ss-selected-store")',
        function (event) {
          event.preventDefault();
          var $this = $(this);
          self.$elem.find('li.ss-selected-store').removeClass(
              'ss-selected-store').attr('aria-selected', 'false');
          $this.addClass('ss-selected-store').attr('aria-selected', 'true');
          self.displayMap($this.find('a[data-storeid]').attr('data-lati'),
              $this.find('a[data-storeid]').attr('data-longi'),
              SVUMaster.bannerNameFormatted,$this.find('a[data-storeid]').attr('data-storeid'));
        });
  };

  this.retrieveStoreInfo = function () {
    var $loader = self.$elem.find('div.ss-loading-container').eq(0);
    var $submit = self.$elem.find('button.ss-submit-button').eq(0).hide();
    var zipCodeVal = self.$elem.find('input#search-zipcode').val();
    var stateVal = self.$elem.find('#search-state').val();
    var cityVal = self.$elem.find('#search-city').val()
    var ajaxData = {
      "banner_id": SVUMaster.bannerId
    };

    if (stateVal && cityVal) {
      ajaxData.city = cityVal;
      ajaxData.state = stateVal;
    } else {
      ajaxData.zipCode = zipCodeVal;
    }

    if (self.$elem.find('div.ss-entry-inline-error').is(':visible')) {
      self.$elem.find('div.ss-entry-inline-error').fadeOut(200);
    }

    if (self.$elem.find('section.ss-map-info-container').is(':visible')) {
      self.$elem.find('section.ss-map-info-container').fadeOut(200);
    }

    $loader.fadeIn(200);
    $.ajax({
      url: '/services/rest/getcloseststores',
      cache: false,
      type: 'POST',
      data: ajaxData,
      success: function (data) {
        var storeInfo = [];
        $loader.hide();
        $submit.show();
        if (data.actionSucceeded) {
          for (var key in data) {
            if (data.hasOwnProperty(key) && data[key] !== true) {
              storeInfo.push(data[key]);
            }
          }

          self.appendStoreInfo(storeInfo);
          self.$elem.find('section.ss-map-info-container').fadeIn(200,
              function () {
                self.$elem.find('button.ss-submit-button').eq(1).focus();
              });
        } else {
          self.showAjaxError(
              '<span>Whoops!</span> We can\'t find a store near this location, please try again.',
              'p');
        }
      },
      error: function () {
        $loader.hide();
        $submit.show();
        self.showAjaxError('There\'s been a server error, please try again.',
            'p');
      }
    });
  };

  this.appendStoreInfo = function (storeInfo) {
    var template;
    var htmlTemplate = [];
    var lati;
    var longi;
    var coords;
    var bannerText = SVUMaster.bannerNameFormatted;
    var storeid;

    for (var i = 0; i < storeInfo.length; i++) {
      coords = storeInfo[i][4].split(',');
      lati = coords[0];
      longi = coords[1];
      storeid = storeInfo[i][3];
      template = "<li role='tab' aria-selected='false'><a href=# data-storeid="
          + storeInfo[i][3] + " data-lati=" + lati + " data-longi=" + longi
          + " >";
      template += "<p>" + storeInfo[i][0].split('(')[0].substr(2,
          storeInfo[i][0].length) + "</p>"; // temp 'styling' fix, should work with backend here to have a better formatted store.  Some mention of stuff inside of parenthesis that may be important to be displayed for some banners but haven't heard what.
      template += "<p>" + storeInfo[i][1] + "</p>";
      template += "<p>" + storeInfo[i][2]
          + "</p><span class='store-selected'><span class='store-selected-check'>&#10004;</span></span></a></li>";
      htmlTemplate.push(template);
      // show first map
      if (!i) {
        this.displayMap(lati, longi, bannerText,storeid);
      }
    }

    var storeList = this.$elem.find('div#ss-store-list-container');

    if (storeList.find('ul').length) {
      storeList.find('ul').remove();
    }

    storeList.html('<ul role="tablist">' + htmlTemplate.join('') + '</ul>');

    (function () {
      var j = 0;
      var interval = setInterval(function () {
        if (j === 3) {
          clearInterval(interval);
          setTimeout(function () {
            self.$elem.find(
                'div#ss-store-list-container > ul > li:first-child').addClass(
                'ss-selected-store').attr('aria-selected', 'true');
            self.$elem.find('section.ss-map-info-container button').fadeIn(
                function () {
                  self.addSelectStoreEventHandlers();
                });
          }, 800);
        }
        self.$elem.find('div#ss-store-list-container > ul > li').eq(j).animate({
          left: '0px'
        }, 1000);
        j++;
      }, 150);
    })();
  };

  this.displayMap = function (lati, longi, storeName,storeId) {
    GMaps.loadGMaps(SVUConstants.GMAPS_CLIENT_ID, SVUMaster.bannerName,
        function () {
          var coords = new google.maps.LatLng(lati, longi);
          if (!self.data.map) {
            var mapOptions = {
              zoom: 15,
              center: coords,
              streetViewControl: false,
              mapTypeControl: false
            };                      
            self.data.map = new google.maps.Map(
                document.getElementById('ss-store-maps-container'), mapOptions);
            //makes sure the map becomes visible upon load, then removes the listener to let the user scroll map around
            google.maps.event.addListener(self.data.map, "idle", function () {
              google.maps.event.trigger(self.data.map, 'resize');
              self.data.map.setCenter(coords);
              google.maps.event.clearListeners(self.data.map, 'idle');
            });
          }

          self.$elem.find('div#ss-store-maps-container > div').attr('role','tab');
          self.$elem.find('div#ss-store-maps-container > div').attr('id',storeId);
          self.$elem.find('div#ss-store-maps-container > div').attr('aria-controls',storeId);          
          // add marker
          if (!self.data.mapMarker) {
            self.data.mapMarker = GMaps.addMarker(coords, self.data.map, null,
                null, storeName);
          } else {
            self.data.mapMarker.setMap(null);
            self.data.mapMarker = GMaps.addMarker(coords, self.data.map, null,
                null, storeName);
          }
          self.data.map.setCenter(coords);
        });
  };

  this.submitSelectedStore = function () {
    var ajaxData = {
      store_id: this.$elem.find('li.ss-selected-store a').attr('data-storeid'),
      banner_id: SVUMaster.bannerId
    };

    this.$elem.find('button.ss-submit-button').eq(1).hide();
    this.$elem.find('div.ss-loading-container').eq(1).fadeIn(100);

    CustomerInformation.setStore(ajaxData.store_id).then(
        function (successResponse) {
          //             if (data.actionSucceeded) {
          if (options.isMyAccount || options.isManuallySelecting) {
            self.data.shouldReload = true;
          }
          if (options.isManuallySelecting || options.shouldCloseModal) {
            PageHelper.fireMyStoreAjax();
            self.closeApp();
          } else {
            if(UserHelper.needsLoyaltyProgramPrompt()) {
              self.navigateToPage('RewardCardConfirm');
            } else if(UserHelper.needsAlternateIdInformation()){
              SVUSignup.navigateAlternateIdPathExistingWindow(self, options);
            } else {
              self.navigateToPage('Welcome');
            }
          }
        }, function (errorResponse) {
          self.$elem.find('button.ss-submit-button').eq(1).show();
          self.$elem.find('div.ss-loading-container').eq(1).hide();
          self.showAjaxError(
              '<span>Whoops!</span> There\'s been an error setting your store, please try again.',
              'p');
        });
  };
};

SimpleSignup.SelectStore.prototype = new SimpleSignup.Validation();

// Welcome 03

SimpleSignup.Welcome = function (options) {
  var self = this;
  options = options || {};
  options.userEmail = this.data.userEmail;

  this.init = function () {
    var afterMarkupLoadedCallback = function () {
      self.addEventHandlers();
    };
    this.coreInit('welcome-template.js', options, afterMarkupLoadedCallback);
  };

  this.addEventHandlers = function () {
    this.$elem.on('click', 'button.ss-submit-button', function (event) {
      event.preventDefault();
      self.closeApp();
    });
  };
};

SimpleSignup.Welcome.prototype = new SimpleSignup.UserInfo();

// Signin 06
SimpleSignup.Signin = function (options) {
  var self = this;
  options = options || {};

  this.init = function () {
    if (!UserHelper.isLoggedIn() || options.isLinkingAccount) {
      var afterMarkupLoadedCallback = function () {
        self.addEventHandlers();
        self.addEmailEventHandlers();
      };
      this.coreInit('signin-template.js', options, afterMarkupLoadedCallback);
    }
  };

  this.fillUserNameField = function () {
    var user = $.cookie('userCookie');
    if (user && user !== '\"\"') {
      this.$elem.find('input#ss-email-input').val(user);
      this.$elem.find('input#ss-remember-login').prop('checked', true);
    } else {
      try {
      } catch (e) {
        // not sure why this is failing/being fired here after 500 on submit but hey 1 try/catch in a 3000 line app isn't bad right..?
        //console.log('input focus failing');
      }
    }
  };

  this.addEventHandlers = function () {
    this.$elem.on('click', 'button.ss-submit-button', function (event) {
      event.preventDefault();
      if (!FormHelper.isDisabled(event.target)) {
        if (self.$elem.find('div.ss-entry-inline-error').is(':visible')) {
          self.$elem.find('div.ss-entry-inline-error').fadeOut(200);
        }
        self.loginSubmit();
      }
    });

    this.$elem.on('click',
        'a.ss-forgot-password, div.ss-login-inline-error p a',
        function (event) {
          event.preventDefault();
          self.navigateToPage('ForgotPassword');
        });

    this.$elem.on('click', 'p.ss-need-account-prompt a', function (event) {
      event.preventDefault();
      self.navigateToPage('Signup');
    });

    this.$elem.on('click', 'a.ss-facebook-link', function (event) {
      event.preventDefault();
      FB.login(UserHelper.handleFacebookStatus, {scope: SVUMaster.fbPermissionsScope, return_scopes: true});
      self.navigateToPage('SocialLoginWait', {isSignup: false});
    });
  };

  this.loginSubmit = function () {
    var rememberMe = this.$elem.find('input#ss-remember-login').is(':checked')
        ? true : false;
    var username = $.trim(this.$elem.find('input#ss-email-input').val());
    var password = $.trim(this.$elem.find('input#ss-password-login').val());

    this.$elem.find('button.ss-submit-button').hide();
    this.$elem.find('div.ss-loading-container').fadeIn(100);

    var displayError = function (data) {
      //Error
      var formattedData = 'We\'re sorry, there has been a server error, please try again.';
      if (data.message) {
        formattedData = data.message;
      }

      self.showAjaxError(formattedData, 'p');
      self.$elem.find('div.ss-loading-container').hide();
      self.$elem.find('button.ss-submit-button').show();

    };

    var handlePostSignin = function (username) {

      //GA for sign in
      if (typeof (dataLayer) !== "undefined") {
        dataLayer.push({
          'userAccountType': 'sign-in'
        });
      }

      self.data.userEmail = username;

      // todo:
      // shopping list tools doesn't use a standard API call,
      // so to force this data to update we have to refresh the page.
      // checking by looking at angular root scope for shoppinglisttools
      var angularBaseScopeOptions = angular.element(
          '.angular-base').scope().options;
      if (angularBaseScopeOptions
          && angularBaseScopeOptions.shoppingListTools) {
        self.data.shouldReload = true;
      }

      PageHelper.loginWidgetAjax();
      if(UserHelper.needsAlternateIdInformation()){
        options.isSignin = true;
        SVUSignup.navigateAlternateIdPathExistingWindow(self, options);
      } else {
        self.closeApp();
      }
      
      var successUrl = "/tools/resetpassword/success.html"
      if (window.location.toString().match(successUrl)) {
        window.location.href = "/"
      }
    };

    CustomerInformation.login("NATIVE", username, password).then(
        function (accountData) {
          Granite.csrf.refreshToken();
          FirebaseHelper.authorize(function () {
            handlePostSignin(username)
          })
        }, displayError);
  };
};

SimpleSignup.Signin.prototype = new SimpleSignup.Password();

// create or update phone number

SimpleSignup.PhoneNumber = function (options) {
  var self = this;
  options = options || {};

  // Ugly hack to get around previousContactInfo not being defined in other files
  if (typeof previousContactInfo === "undefined") {
    window.previousContactInfo = {};
  }

  this.init = function () {
    var afterMarkupLoadedCallback = function () {
      self.addEventHandlers();
    };

    this.coreInit('editphone-template.js', options, afterMarkupLoadedCallback);
  };

  this.addEventHandlers = function () {
    this.$elem.on('click', 'button.ss-submit-button', function (event) {
      event.preventDefault();
      if (!FormHelper.isDisabled(event.target)) {
        if (self.$elem.find('div.ss-entry-inline-error').is(':visible')) {
          self.$elem.find('div.ss-entry-inline-error').fadeOut(200);
        }
        self.PhoneNumberSubmit();
      }
    });
    
    this.$elem.on('click', 'a.ss-not-now', function(){
      event.preventDefault();
      UserHelper.setPromptedForAlternateId(true);
			if(!options.isSignin){
        self.navigateToPage('Welcome');
      } else {
        self.closeApp()
      }
    })
		
		this.$elem.on('click', 'a.ss-not-again', function(){
      event.preventDefault();
      UserHelper.setPromptedForAlternateIdNotAgain(true);
		  if(!options.isSignin){
        self.navigateToPage('Welcome');
      } else {
        self.closeApp()
      }
    })

    this.$elem.on('click', 'div.ss-phone-inuse-message-lower a',
        function (event) {
          event.preventDefault();
          self.navigateToPage('AddRewardsCard', {
            isMyAccount: !!options.isMyAccount,
            isLinkingAccount: true
          });
        });
  };

  this.PhoneNumberSubmit = function () {

    var phoneNumber = $('#ss-signup-phone-1').val() + $(
        '#ss-signup-phone-2').val() + $('#ss-signup-phone-3').val();
    this.data.wantedCardlessID = phoneNumber;

    this.$elem.find('button.ss-submit-button').hide();
    this.$elem.find('div.ss-loading-container').fadeIn(100);
    this.$elem.find('[class^="ss-phone-inuse-message"]').hide();
    self.$elem.find('a.ss-not-now').hide();
    CustomerInformation.updatePhone(phoneNumber, SVUMaster.phoneMapping, true)
    .then(function (data) {

      // Success
      UserHelper.setPromptedForAlternateId(true);
      if (options.isMyAccount) {
        self.data.shouldReload = true;
        self.closeApp();
      } else if(!options.isSignin){
        self.navigateToPage('Welcome');
      } else {
        self.closeApp()
      }
      
    }, function (data) {

      // Error
      var formattedError = 'We\'re sorry, there has been a server error, please try again.';
      if (data && data.message && data.message.indexOf('in use') > 0) {
        self.$elem.find('[class^="ss-phone-inuse-message"]').show();
        formattedError = data.message;
      } else if (data.message) {
        formattedError = data.message;
      }
      self.$elem.find('div.ss-loading-container').hide();
      self.$elem.find('button.ss-submit-button').show();
      self.$elem.find('a.ss-not-now').show();
      self.showAjaxError(formattedError, 'p');
    });
  };
};

SimpleSignup.PhoneNumber.prototype = new SimpleSignup.Validation();

SimpleSignup.AlternateId = function (options) {
  var self = this;
  options = options || {};

  // Ugly hack to get around previousContactInfo not being defined in other files
  if (typeof previousContactInfo === "undefined") {
    window.previousContactInfo = {};
  }

  options.alternateId7 = window.previousContactInfo.alternateId
      ? window.previousContactInfo.alternateId.slice(0, 7) : '';
  options.alternateId4 = window.previousContactInfo.alternateId
      ? window.previousContactInfo.alternateId.slice(7, 11) : '';

  this.init = function () {
    var afterMarkupLoadedCallback = function () {
      self.addEventHandlers();
      self.$elem.find('input[type!=hidden]:first').focus();
    };

    this.coreInit('alternateid-template.js', options,
        afterMarkupLoadedCallback);
  };

  this.addEventHandlers = function () {
    this.$elem.on('click', 'button.ss-submit-button', function (event) {
      event.preventDefault();
      if (!FormHelper.isDisabled(event.target)) {
        if (self.$elem.find('div.ss-entry-inline-error').is(':visible')) {
          self.$elem.find('div.ss-entry-inline-error').fadeOut(200);
        }
        self.AlternateIdSubmit();
      }
    });
    
    this.$elem.on('click', 'a.ss-not-now', function(){
      event.preventDefault();
      UserHelper.setPromptedForAlternateId(true);
      self.closeApp();
    })

    this.$elem.on('click', 'div.ss-alternateid-inuse-message-lower a',
        function (event) {
          event.preventDefault();
          self.navigateToPage('AddRewardsCard', {
            isMyAccount: !!options.isMyAccount,
            isLinkingAccount: true
          });
        });
  };

  this.AlternateIdSubmit = function () {

    var ajaxData = {
      "rewards_number": $('#ss-alternateid-7').val() + $(
          '#ss-alternateid-4').val(),
      "banner_id": SVUMaster.bannerId
    };

    this.data.wantedCardlessID = ajaxData.rewards_number;

    this.$elem.find('button.ss-submit-button').hide();
    this.$elem.find('div.ss-loading-container').fadeIn(100);
    self.$elem.find('a.ss-not-now').hide();
    $.ajax({
      url: '/services/setrewardsaccount',
      cache: false,
      type: 'POST',
      data: ajaxData,
      success: function (data) {
        var formattedError = data.error;
        if (data.actionSucceeded !== true) {
          if (data.actionSucceeded === 'exists') {
            //						self.$elem.find('p.ss-alternateid-description').hide();
            self.$elem.find('[class^="ss-alternateid-inuse-message"]').fadeIn(
                200);
            self.showAjaxError(
                'We\'re sorry, it appears that this cardless-id is already in use, please try again.',
                'p');
          } else {
            self.showAjaxError(
                'We\'re sorry, there has been an error adding your cardless-id, please try again.',
                'p');
          }
          self.$elem.find('div.ss-loading-container').hide();
          self.$elem.find('button.ss-submit-button').show();
          self.$elem.find('a.ss-not-now').show();
        } else {
          UserHelper.setPromptedForAlternateId(true);
          if (options.isMyAccount) {
            self.data.shouldReload = true;
            self.closeApp();
          } else if(!options.isSignin){
            self.navigateToPage('Welcome');
          } else {
            self.closeApp();
          }
          
        }
      },
      error: function () {
        self.$elem.find('div.ss-loading-container').hide();
        self.$elem.find('button.ss-submit-button').show();
        self.$elem.find('a.ss-not-now').show();
        self.showAjaxError(
            'We\'re sorry, there has been a server error, please try again.',
            'p');
      }
    });
  };
};

SimpleSignup.AlternateId.prototype = new SimpleSignup.Validation();

// Waiting modal for while social login finishes

SimpleSignup.SocialLoginWait = function (options) {
  var self = this;
  options = options || {};

  this.init = function () {
    var afterMarkupLoadedCallback = function () {
      self.addEventHandlers();
      self.$elem.find('button')[0].focus();
    };
    this.coreInit('social-login-wait-template.js', options,
        afterMarkupLoadedCallback);
  };

  this.addEventHandlers = function () {
    this.$elem.on('click', 'button.ss-submit-button', function (event) {
      event.preventDefault();
      self.closeApp();
    });

    this.$elem.on('click', 'a.ss-go-back', function (event) {
      event.preventDefault();
      if (options.isSignup) {
        self.navigateToPage('Signup');
      } else {
        self.navigateToPage('Signin');
      }
    });
  };
};

SimpleSignup.SocialLoginWait.prototype = new SimpleSignup.Core();

// Simple Message Modal

SimpleSignup.SimpleMessage = function (options) {
  var self = this;
  options = options || {};

  this.init = function () {
    var afterMarkupLoadedCallback = function () {
      self.addEventHandlers();
      self.$elem.find('button')[0].focus();
    };
    this.coreInit('simple-message.js', options, afterMarkupLoadedCallback);
  };

  this.addEventHandlers = function () {
    this.$elem.on('click', 'button.ss-submit-button', function (event) {
      event.preventDefault();
      if (options.shouldReload) {
        self.data.shouldReload = true;
      }
      self.closeApp();
    });
  };
};

SimpleSignup.SimpleMessage.prototype = new SimpleSignup.Core();

//Page Refresh Modal

SimpleSignup.PageRefresh = function (options) {
  var self = this;
  options = options || {};

  this.init = function () {
    var afterMarkupLoadedCallback = function () {
      self.addEventHandlers();
      self.$elem.find('button')[0].focus();
    };
    this.coreInit('page-refresh-template.js', options,
        afterMarkupLoadedCallback);
  };

  this.addEventHandlers = function () {

    this.$elem.on('click', 'button.ss-submit-button', function (event) {
      event.preventDefault();
      if (options.shouldReload) {
        self.data.shouldReload = true;
      }
      self.closeApp();
    });

    this.$elem.on('click', '.ss-cancel-button', function (event) {
      event.preventDefault();
      PageHelper.refreshThePage(900000);
      self.closeApp();
    });
  };
};

SimpleSignup.PageRefresh.prototype = new SimpleSignup.Core();

// Forgot password

SimpleSignup.ForgotPassword = function (options) {
  var self = this;
  options = options || {};

  this.init = function () {
    var afterMarkupLoadedCallback = function () {
      self.addEventHandlers();
    };
    this.coreInit('forgotpassword-template.js', options,
        afterMarkupLoadedCallback);
  };

  this.addEventHandlers = function () {
    this.$elem.on('click', 'a.ss-go-back', function (event) {
      event.preventDefault();
      self.navigateToPage('Signin');
    });

    //unbinds this click event, as it was binding/firing multiple times for some reason
    //going to refactor modals soon
    this.$elem.off('click', 'button.ss-forgot-password-btn');

    this.$elem.on('click', 'button.ss-forgot-password-btn', function (event) {
      event.preventDefault();
      if (!FormHelper.isDisabled(event.target)) {
        if (self.$elem.find('.ss-entry-inline-error').is(':visible')) {
          self.$elem.find('.ss-entry-inline-error').fadeOut(200);
        }
        self.forgotPasswordSubmit();
      }
    });

    this.$elem.on('click', 'button.ss-forgot-password-confirm-btn',
        function (event) {
          event.preventDefault();
          self.closeApp();
        });
  };

  this.forgotPasswordSubmit = function () {
    this.$elem.find('button.ss-submit-button').eq(0).hide();
    this.$elem.find('div.ss-loading-container').fadeIn(100);
    var user_name = this.$elem.find('input.ss-email-input').val();

    CustomerInformation.sendValidationToken(user_name,
        CustomerInformation.TOKEN_TYPE_FORGOT_PASSWORD)
    .then(function () {
      // success
      self.$elem.children('p, form').fadeOut(function () {
        self.$elem.find('div.ss-entry-inline-error').fadeOut(function () {
          self.$elem.find('div.ss-forgot-password-confirm').fadeIn();
          self.$elem.find('button.ss-submit-button').eq(1).show();
        });
      });

    }, function (data) {

      // Error
      var formattedError = '<span>Whoops!</span> There\'s been a server error, please try again.';
      if (data.details != null && data.message.indexOf("Resource not found")
          > -1) {
        formattedError = 'Please check your email for instructions to reset your password. If you do not receive an email from us, verify that the address you entered is correct.';
      }
      self.showAjaxError(formattedError, 'p');
      self.$elem.find('div.ss-loading-container').hide();
      self.$elem.find('button.ss-submit-button').eq(0).show();
    });
  };
};

SimpleSignup.ForgotPassword.prototype = new SimpleSignup.Validation();

// Reset password, page based only

SimpleSignup.ResetPassword = function () {
  var self = this;

  this.init = function () {
    SimpleSignup.Core.prototype.$elem = $('div.ss-inner-container');
    self.addEventHandlers();
    self.addPasswordEventHandlers();
  };

  this.addEventHandlers = function () {
    this.$elem.on('click', 'button.ss-submit-button', function (event) {
      event.preventDefault();
      if (!FormHelper.isDisabled(event.target)) {
        self.resetPasswordSubmit();
      }
    });
  };

  this.resetPasswordSubmit = function () {
    this.$elem.find('button.ss-submit-button').hide();
    this.$elem.find('div.ss-loading-container').fadeIn(100);
    this.$elem.find('form#ss-page-resetpassword-form').submit();
  };
};

SimpleSignup.ResetPassword.prototype = new SimpleSignup.Password();

// pages/modals for carded banners (cub), no classes in this file


// 'do you have a my cub rewards card?' with 3 radio buttons

SimpleSignup.RewardCardConfirm = function (options) {
    var self = this;
    options = options || {};

    this.init = function () {
        var afterMarkupLoadedCallback = function () {
            self.addEventHandlers();
        };

        this.coreInit('rewardcardconfirm-template.js', options, afterMarkupLoadedCallback);
    };

    this.addEventHandlers = function () {
        this.$elem.on('change', 'input', function () {
            self.$elem.find('button.ss-submit-button').removeClass('disabled');
            if ($(this).attr('id') === 'confirm-rewards-no-no') {
            	self.$elem.find('p.confirm-rewards-no-no-warning').fadeIn();
            } else {
                self.$elem.find('p.confirm-rewards-no-no-warning').fadeOut();
            }
        });
        this.$elem.on('click', 'button.ss-submit-button', function (event) {
            event.preventDefault();
            if (!$(this).hasClass('disabled')) {
                var checked = self.$elem.find('input[name="ss-card-confirm-group"]:checked').val();
                if (checked === 'ss-card-confirm-no-yes') {
                    self.data.cardConfirm = CustomerInformation.LOYALTY_CARD_PREFERENCE_GETONE;
//                    self.data.cardConfirm = 'new';
                    self.data.myAccountCardStatus = CustomerInformation.LOYALTY_CARD_PREFERENCE_GETONE;
                    self.navigateToPage('ContactInfo', {isMyAccountNewCard: true});
                } else if (checked === 'ss-card-confirm-yes') {
                    self.data.cardConfirm = CustomerInformation.LOYALTY_CARD_PREFERENCE_YES;
//                    self.data.cardConfirm = 'existing';
                    self.navigateToPage('AddRewardsCard');
                } else {
                    CustomerInformation.updateProfile({
                        "loyaltyCardPreference" : CustomerInformation.LOYALTY_CARD_PREFERENCE_NO
                    })
                    if(UserHelper.needsAlternateIdInformation()){
                      SVUSignup.navigateAlternateIdPathExistingWindow(self, options);
                    } else {
                      self.navigateToPage('Welcome');
                    }
                }
            }
        });
    };

};

SimpleSignup.RewardCardConfirm.prototype = new SimpleSignup.Core();

// 09 add an existing rewards card to an account

SimpleSignup.AddRewardsCard = function (options) {
    var self = this;
    options = options || {};

    this.init = function () {
        var afterMarkupLoadedCallback = function () {
            self.addEventHandlers();
            SVUMisc.placeHolder();
        };
        this.coreInit('linkaccounts-template.js', options, afterMarkupLoadedCallback);
    };

    this.addEventHandlers = function () {
        this.$elem.on('click', 'button.ss-submit-button', function (event) {
            event.preventDefault();
            if(!FormHelper.isDisabled(event.target)) {
                if (self.$elem.find('div.ss-entry-inline-error').is(':visible')) {
                    self.$elem.find('div.ss-entry-inline-error').fadeOut(200);
                }
                self.addRewardsSubmit();
            }
        });
    };

    this.addRewardsSubmit = function () {
        var cardNumber = this.$elem.find('#ss-add-rewards-card-number-input').val();
        var lastName = this.$elem.find('#ss-add-rewards-lastname-input').val();

        this.$elem.find('button.ss-submit-button').hide();
        this.$elem.find('div.ss-loading-container').fadeIn(100);

        CustomerInformation.claimCard(cardNumber, lastName)
        .then(function (data) {
        	
        	// Success
            if (options.isLinkingAccount) {
                if (options.isMyAccount) {
                    self.data.shouldReload = true;
                }
                self.closeApp();
            } else {
                if(UserHelper.needsAlternateIdInformation()){
                  SVUSignup.navigateAlternateIdPathExistingWindow(self, options);
                } else {
                  self.navigateToPage('Welcome');
                }
            }
            
        },function (data) {

        	// Error 
        	var formattedError = 'There\'s been a server error, please try again.';
	    	if(data.message && data.message == 'Error claiming card'){
	    		formattedError = '<span>Whoops!</span> We were unable to find this account, please try again. ';
				self.$elem.find('input#ss-add-rewards-lastname-input')[0].focus();
	    	}
	    	
	        if(data.message && data.message.indexOf("Banner is invalid") > -1){
		    	formattedError =  '<span>Whoops!</span> We are unable to find this accound for this banner, please try again.';
				self.$elem.find('input#ss-add-rewards-lastname-input')[0].focus();
            }

	        self.$elem.find('div.ss-loading-container').hide();
	        self.$elem.find('button.ss-submit-button').show();
	        self.showAjaxError(formattedError, 'p');
			self.$elem.find('input#ss-add-rewards-lastname-input')[0].focus();
        });
    };
};

SimpleSignup.AddRewardsCard.prototype = new SimpleSignup.Validation();

// 11 confirmation screen that a card was added to an account

SimpleSignup.CongratsAdded = function (options) {
    var self = this;
    options = options || {};

    this.init = function () {
        var afterMarkupLoadedCallback = function () {
            self.addEventHandlers();
            self.$elem.find('button')[0].focus();
        };
        this.coreInit('congratsadded-template.js', options, afterMarkupLoadedCallback);
    };

    this.addEventHandlers = function () {
        this.$elem.on('click', 'button.ss-submit-button', function (event) {
            event.preventDefault();
            SVUSignup.navigateAlternateIdPathExistingWindow(self, options);
        });
    };
};

SimpleSignup.CongratsAdded.prototype = new SimpleSignup.Core();

// 12 adding contact info to an account
SimpleSignup.ContactInfo = function (options) {
    var self = this;
    options = options || {};

    // Ugly hack to get around previousContactInfo not being defined in other files
    if (typeof previousContactInfo === "undefined") {
        window.previousContactInfo = {};
    }

    this.init = function () {
        var afterMarkupLoadedCallback = function () {
            //template doesn't handle selects very well, doing this manually
            $('#state').val(previousContactInfo.state || "");
            self.$elem.find('input#ss-signup-firstname')[0].focus();
            self.addEventHandlers();
            if (options.isConfirm) {
                self.fillConfirmInfo();
//                self.data.myAccountCardStatus = CustomerInformation.LOYALTY_CARD_PREFERENCE_YES;
            }

        };
        if (options.isMyAccountNewCard) {
            this.data.myAccountCardStatus = CustomerInformation.LOYALTY_CARD_PREFERENCE_GETONE;
            self.data.cardConfirm = CustomerInformation.LOYALTY_CARD_PREFERENCE_GETONE;
        }
        
        if(options.updateCustomer){
        	self.data.updateCustomer = true;
        }else 
        	self.data.updateCustomer = false;
        
        this.coreInit('contactinfo-template.js', options, afterMarkupLoadedCallback);
    };

    this.addEventHandlers = function () {
        this.$elem.on('submit', 'form', function (event) {
            event.preventDefault();
            var cb = function () {
                self.contactInfoSubmit();
            };

            if(!FormHelper.isDisabled(event.target)) {
                if (self.$elem.find('div.ss-entry-inline-error').is(':visible')) {
                    self.$elem.find('div.ss-entry-inline-error').fadeOut(200);
                }
                QAS_Verify(cb);
            }
        });
    };

    this.fillConfirmInfo = function () {
        var $fields = this.$elem.find('input').add('select');
        var i = 0;
        for (var key in this.data.contactInfo) {
            if (this.data.contactInfo.hasOwnProperty(key)) {
                $fields.eq(i).val(this.data.contactInfo[key]);
                i++;
            }
        }
    };

    this.contactInfoSubmit = function () {
        var $userInputs = this.$elem.find('input, select').not('[type="hidden"]');
        var i = 0;
        var ajaxData;

        // crazy dangerous -- just throwing in the values the order they are on the page.  Not messing with 
        // since this is getting redone though.
        for (var key in this.data.userInfo) {
            if (this.data.userInfo.hasOwnProperty(key)) {
                this.data.userInfo[key] = $.trim($userInputs.eq(i).val());
                i++;
            }
        }
        
        
        
        
        
        
        
        

        ajaxData = this.data.userInfo;
//        ajaxData.banner_id = SVUMaster.bannerId;
//        ajaxData.wantedDigitalId = this.data.wantedDigitalId ? this.data.wantedDigitalId : null;

        this.$elem.find('button.ss-submit-button').hide();
        this.$elem.find('div.ss-loading-container').fadeIn(100);
        
        
        
        
        
        var customerInfoAjaxData = this.data.userInfo;
        var customerInfoProfile = {
            "firstName" : customerInfoAjaxData.userFirstName,
            "lastName" : customerInfoAjaxData.userLastName,
            "address" : {
                "streetAddress" : customerInfoAjaxData.userAddress1,
                "city" : customerInfoAjaxData.userCity,
                "state" : customerInfoAjaxData.userState,
                "zipcode" : customerInfoAjaxData.userZip
            }
        }
        
        if(self.data.cardConfirm != null){
            customerInfoProfile.loyaltyCardPreference = self.data.cardConfirm;
        }
        

        customerInfoProfile.updateCustomer = self.data.updateCustomer;
        
        CustomerInformation.updateProfile(customerInfoProfile).then(function(profileSucc){
            
            function postUpdate(){
                if (options.isMyAccount) {
                    self.data.shouldReload = true;
                }
                if(!UserHelper.needsStoreSet() && (options.isMyAccountNewCard || options.isMyAccountExistingCard)){
                    if(self.data.myAccountCardStatus === CustomerInformation.LOYALTY_CARD_PREFERENCE_GETONE || self.data.cardConfirm === CustomerInformation.LOYALTY_CARD_PREFERENCE_GETONE){
                        self.navigateToPage('CongratsNotAdded', options);
                    } else if(self.data.myAccountCardStatus === CustomerInformation.LOYALTY_CARD_PREFERENCE_YES || self.data.cardConfirm === CustomerInformation.LOYALTY_CARD_PREFERENCE_YES){
                        self.navigateToPage('CongratsAdded', options);
                    } else {
                        self.closeApp();
                    }
                } else if(UserHelper.needsStoreSet()){
                    self.navigateToPage('SelectStore');
                } else {
                    self.closeApp();
                }
            }
            if(customerInfoProfile.loyaltyCardPreference){
                CustomerInformation.getCustomer().then(function(cust){
                    if(cust && cust.account && cust.account.digitalId && !self.data.rewardsCardNumber){
                        self.data.rewardsCardNumber = cust.account.digitalId;
                    } 
                    postUpdate();
                }, function(failGet){
                    postUpdate();
                })
            } else {
                postUpdate();
            }
        }, function(profileErr){
            self.$elem.find('button.ss-submit-button').show();
                self.$elem.find('div.ss-loading-container').hide();
                self.showAjaxError('There\'s been a server error, please try again.', 'p');
        });
    };
};

SimpleSignup.ContactInfo.prototype = new SimpleSignup.UserInfo();

// 13 congrats page for a new user signing up for a new card

SimpleSignup.CongratsNotAdded = function (options) {
    var self = this;
    options = options || {};
    options.userFirstName = this.data.userInfo.userFirstName;
    options.userLastName = this.data.userInfo.userLastName;
    options.userAddress1 = this.data.userInfo.userAddress1;
    options.userCity = this.data.userInfo.userCity;
    options.userState = this.data.userInfo.userState;
    options.userZip = this.data.userInfo.userZip;
    options.barCode = '/services/barcode?msg=' + this.data.rewardsCardNumber + '&isCard=true';

    this.init = function () {
        var afterMarkupLoadedCallback = function () {
            self.addEventHandlers();
        };
        this.coreInit('congratsnotadded-template.js', options, afterMarkupLoadedCallback);
    };

    this.addEventHandlers = function () {
        this.$elem.on('click', 'a.ss-print-card', function (event) {
            $('html').addClass('ss-print');
            event.preventDefault();
            window.print();
            $('html').removeClass('ss-print');
        });
        
        this.$elem.on('click', 'button.ss-submit-button', function (event) {
            event.preventDefault();
            SVUSignup.navigateAlternateIdPathExistingWindow(self, options);
        });
    };
};

SimpleSignup.CongratsNotAdded.prototype = new SimpleSignup.ContactInfo();

SimpleSignup.UpdateCommunicationPreferences = function (options) {
	var self = this;
	options = options || {};
    var myCommPrefs = angular.element('.angular-base').scope().options.communicationPreferences;

	options.currentEmailPref = myCommPrefs.prefEmail;
	options.currentPhonePref = myCommPrefs.prefSMS;
	options.currentMailPref = myCommPrefs.prefMail;

	options.currentEmail = myCommPrefs.email || "";

	options.currentAreaCode = myCommPrefs.area || "";
	options.currentPhone3 = myCommPrefs.digit3 || "";
	options.currentPhone4 = myCommPrefs.digit4 || "";

	options.currentFirstName = myCommPrefs.userFirstName || "";
	options.currentLastName = myCommPrefs.userLastName || "";
	options.currentStreet = myCommPrefs.userAddress || "";
	options.currentCity = myCommPrefs.userCity || "";
	options.currentState = myCommPrefs.userState || "";
	options.currentZip = myCommPrefs.userZipcode || "";

    options.bannerNameFormatted = SVUMaster.bannerNameFormatted || "*** Site Configuration banner name formatted property not set. ***";

	this.init = function () {

		var afterMarkupLoadedCallback = function () {

			self.addressContainer = $('.communication-address-container');
			self.mainCommPrefContainer = $('.communication-preferences-container');
			self.editAddressLink = $("#editAddress");

			self.addEventHandlers();

			//doing this with jQuery magic, because i didn't want to butcher the underscore template
			//options.currentState
			$('#state').val(options.currentState);

			if (options.currentFirstName === ""){
				// console.log('no address exists');
				$('.showAddAddress').show();
				$('.showExistingAddress').hide();
				$('#editAddress').hide();

			}

			self.setCommEmail = $('#currentCommEmail'),
			self.setCommSMS = $('#currentCommSMS'),
			self.setCommMail = $('#currentCommMail'),

			self.checkCommEmail = $('#checkIfEmail'),
			self.checkCommSMS = $('#checkIfSMS'),
			self.checkCommMail = $('#checkIfMail');

			//clear out ones that are empty
			if (!options.currentEmail || !options.currentEmailPref){
				self.setCommEmail.detach();
				self.checkCommEmail.prop('checked', false);
			}

			//if first val empty, it's invalid anyway
			if (!options.currentAreaCode || !options.currentPhonePref){
				self.setCommSMS.detach();
				self.checkCommSMS.prop('checked', false);
			}

			//if first val empty, it's invalid anyway
			if (!options.currentFirstName || !options.currentMailPref){
				self.setCommMail.detach();
				self.editAddressLink.detach();
				self.checkCommMail.prop('checked', false);
			}

			//detach the address container until we need it
			self.addressContainer.detach();

		};

		this.coreInit('myaccount-updatecommunicationpreferences-template.js', options, afterMarkupLoadedCallback);
	};

	this.addEventHandlers = function () {
		this.$elem.on('click', 'button.ss-submit-button.ss-update-communication-preferences', function(event) {
			event.preventDefault();
			if(!FormHelper.isDisabled(event.target)) {
				if (self.$elem.find('div.ss-entry-inline-error').is(':visible')) {
					self.$elem.find('div.ss-entry-inline-error').fadeOut(200);
				}
				self.communicationPreferencesSubmit();
			}
		});

		this.$elem.on('click', 'button.ss-submit-button.ss-communication-preferences-address-btn', function(event) {
			event.preventDefault();
            self.$elem.find('button.ss-submit-button').hide();
            self.$elem.find('div.ss-loading-container').fadeIn(100);


			var cb = function () {

				//put in the new address values, now
				//save the new address fields to the object, detach/reattach the right fields, populate the data
				//TODO: This should all be angular, when there's time to refactor.
				if ($.trim($('#ss-signup-firstname').val())){
					options.currentFirstName = $.trim($('#ss-signup-firstname').val()).toString();
					options.currentLastName = $.trim($('#ss-signup-lastname').val()).toString();
					options.currentStreet = $.trim($('#address1').val()).toString();
					options.currentCity = $.trim($('#city').val()).toString();
					options.currentState = $.trim($('#state').val()).toString();
					options.currentZip = $.trim($('#zip').val()).toString();
				}

				self.addressContainer.detach();
				$('.ss-updatecommunicationpreferences-container').append(self.mainCommPrefContainer);

				$('.showAddAddress').hide();
				$('.showExistingAddress').show();
				$('#editAddress').show();


				$('#currentFirstName').html(options.currentFirstName);
				$('#currentLastName').html(options.currentLastName);
				$('#currentStreet').html(options.currentStreet);
				$('#currentCity').html(options.currentCity);
				$('#currentState').html(options.currentState);
				$('#currentZip').html(options.currentZip);

				$('#fixAddressValidation').val('true');

                self.$elem.find('div.ss-loading-container').hide();
                self.$elem.find('button.ss-submit-button').show();

			};

			if(!FormHelper.isDisabled(event.target)) {
				if (self.$elem.find('div.ss-entry-inline-error').is(':visible')) {
					self.$elem.find('div.ss-entry-inline-error').fadeOut(200);
				}
				QAS_Verify(cb);
			}

		});


		this.$elem.on('click', 'a.ss-edit-address', function(event){
			event.preventDefault();
			self.mainCommPrefContainer.detach();
			$('.ss-updatecommunicationpreferences-container').append(self.addressContainer);
			self.addressContainer.show();

			//if this is the first time, add event handlers
			if (!options.addressEventsCreated){
				// self.addEventHandlers();

				options.addressEventsCreated = true;
			}

		});

		this.$elem.on('click', 'a.ss-back', function(event){
			event.preventDefault();
			self.addressContainer.detach();
			$('.ss-updatecommunicationpreferences-container').append(self.mainCommPrefContainer);

		});

		//checkbox toggles
		this.$elem.on('click', 'input[type="checkbox"]', function(event){

			switch(event.target.id){
				case "checkIfEmail":
					if (self.checkCommEmail.prop("checked")){
						self.checkCommEmail.closest('li').append(self.setCommEmail);
					} else {
						self.setCommEmail.detach();
					}
					break;
				case "checkIfSMS":
					if (self.checkCommSMS.prop("checked")){
						self.checkCommSMS.closest('li').append(self.setCommSMS);
					} else {
						self.setCommSMS.detach();
					}
					break;
				case "checkIfMail":
					if (self.checkCommMail.prop("checked")){
						self.checkCommMail.closest('li').append(self.setCommMail).append(self.editAddressLink);
					} else {
						self.setCommMail.detach();
						self.editAddressLink.detach();
					}
					break;
			}
		});
	};

	this.communicationPreferencesSubmit = function () {
		this.$elem.find('button.ss-submit-button').hide();
        this.$elem.find('div.ss-loading-container').fadeIn(100);

        var profileUpdate = {};
        var commUpdate = {};

        
        
        
        if($('#currentCommEmail').length){
            profileUpdate.email = $('#currentCommEmail input').val();
        }
        
        if($('#checkIfEmail').length){
            commUpdate.acceptEmail = $('input#checkIfEmail').prop('checked') ? true : false;
        }
    
        if ($('#currentCommSMS').length){
            var phone1 = $.trim($('#phoneAreaCode').val()) || options.currentAreaCode;
            var phone2 = $.trim($('#phone3').val()) || options.currentPhone3;
            var phone3 = $.trim($('#phone4').val()) || options.currentPhone4;
            
            var phoneConcatenated = phone1 + phone2 + phone3;
			if(SVUMaster.phoneMapping === "homephone"){
                profileUpdate.homePhone = phoneConcatenated;
            } else if(SVUMaster.phoneMapping === "mobilephone"){
                profileUpdate.mobilePhone = phoneConcatenated;
            }
            // always update cardlessId
            profileUpdate.cardlessId = phoneConcatenated;
		}
        
        if($('#checkIfSMS').length){
            commUpdate.acceptSms = $('input#checkIfSMS').prop('checked') ? true : false;
        }
            
        if ($('#currentCommMail').length){
            profileUpdate.firstName = options.currentFirstName,
            profileUpdate.lastName = options.currentLastName,
			profileUpdate.address = {
                "streetAddress" : options.currentStreet,
                "city" : options.currentCity,
                "state" : options.currentState,
                "zipcode" : options.currentZip
            }
            
		}
        
        if($('#checkIfMail').length){
            commUpdate.acceptDirectMail = $('input#checkIfMail').prop('checked') ? true : false;
        }
        
        CustomerInformation.updateProfile(profileUpdate).then(function(profileSucc){
            CustomerInformation.updateCommunication(commUpdate).then(function(commSucc){
                window.location.reload();
            }, function(commErr){
                var formattedError = '<span>Whoops!</span> There was an issue while updating communication preferences.';
                self.showAjaxError(formattedError, 'p');
                self.$elem.find('div.ss-loading-container').hide();
                self.$elem.find('button.ss-submit-button').show();
            })
        }, function(profileErr){
            self.$elem.find('div.ss-loading-container').hide();
            self.$elem.find('button.ss-submit-button').show();
            self.showAjaxError('<span>Whoops!</span> There\'s been a server error, please try again.', 'p');
        });
	};
};

SimpleSignup.UpdateCommunicationPreferences.prototype = new SimpleSignup.Validation();

SimpleSignup.UpdatePassword = function (options) {
	var self = this;
	options = options || {};

	this.init = function () {
		var afterMarkupLoadedCallback = function () {
			self.addEventHandlers();
			self.addEmailEventHandlers();
			self.addPasswordEventHandlers();
		};
		this.coreInit('myaccount-updatepassword-template.js', options, afterMarkupLoadedCallback);
	};

	this.addEventHandlers = function () {
		this.$elem.on('click', 'button.ss-submit-button', function(event) {
			event.preventDefault();
			if(!FormHelper.isDisabled(event.target)) {
				if (self.$elem.find('div.ss-entry-inline-error').is(':visible')) {
					self.$elem.find('div.ss-entry-inline-error').fadeOut(200);
				}
				self.updatePasswordSubmit();
			}
		});
	};

	this.updatePasswordSubmit = function () {
		this.$elem.find('button.ss-submit-button').hide();
        this.$elem.find('div.ss-loading-container').fadeIn(100);


		var ajaxData = {
			banner_id: SVUMaster.bannerId,
			j_password: this.$elem.find('input#ss-old-password').val(),
			newpassword: this.$elem.find('input#ss-password-login').val(),
			verifynewpassword: this.$elem.find('input#ss-resetpassword-input2').val()
		};

        
        CustomerInformation.updatePassword(ajaxData.j_password, ajaxData.newpassword).then(function(passwordSucc){
            self.closeApp();
            window.location.reload();
        }, function(passwordErr){
            self.$elem.find('div.ss-loading-container').hide();
            self.$elem.find('button.ss-submit-button').show();
            var formattedError = 'There\'s been a server error, please try again.';
            if(passwordErr && passwordErr.message){
                formattedError = passwordErr.message;
            }
            self.showAjaxError(formattedError, 'p');
        });
        
//		$.ajax({
//			url: '/services/updatepassword',
//			type: 'POST',
//			data: ajaxData,
//			cache: false,
//			success: function (data) {
//				if (data.actionSucceeded) {
//					self.closeApp();
//					window.location.reload();
//				} else {
//					self.showAjaxError(data.error, 'p');
//                    self.$elem.find('div.ss-loading-container').hide();
//					self.$elem.find('button.ss-submit-button').show();
//				}
//			},
//			error: function () {
//                self.$elem.find('div.ss-loading-container').hide();
//				self.$elem.find('button.ss-submit-button').show();
//				self.showAjaxError('There\'s been a server error, please try again.', 'p');
//			}
//		});
	};
};

SimpleSignup.UpdatePassword.prototype = new SimpleSignup.Password();

SimpleSignup.RemoveCard = function (options) {
	var self = this;
	options = options || {};

	this.init = function () {
		var afterMarkupLoadedCallback = function () {
			self.addEventHandlers();
			self.$elem.find('button')[0].focus();
		};
		this.coreInit('myaccount-removecard-template.js', options, afterMarkupLoadedCallback);
	}; 

	this.addEventHandlers = function () {
		this.$elem.on('click', 'a.ss-cancel-remove', function(event) {
			event.preventDefault();
			self.closeApp();
		});

		this.$elem.on('click', 'button.ss-submit-button', function(event) {
			event.preventDefault();
			self.removeCardSubmit();
		});
	};

	this.removeCardSubmit = function () {
		this.$elem.find('button.ss-submit-button').hide();
        this.$elem.find('div.ss-loading-container').fadeIn(100);

		CustomerInformation.removeCard()
		.then(function (data) {
		
			// Success
			self.closeApp();
			window.location.reload();
		}, function (data) {

			// Error 
			var error = '<span>Whoops!</span> There was an error deleting your card, please try again.';
			if(data && data.details)
				error = data.details;
			self.showAjaxError(error, 'p');
            self.$elem.find('div.ss-loading-container').hide();
			self.$elem.find('button.ss-submit-button').show();
		});
	};
};

SimpleSignup.RemoveCard.prototype = new SimpleSignup.Validation();

SimpleSignup.LegalTerms = function (options) {
	var self = this;
	options = options || {};

	//options.legalDescription

	this.init = function () {
		var afterMarkupLoadedCallback = function () {
		};

		$.ajax({
			url: options.termsUrl,
			type: 'GET',
			cache: false,
			success: function (data) {
				if (data.actionSucceeded) {
					options.couponTerms = data.couponTerms;
				}
				self.coreInit('couponlegalterms-template.js', options, afterMarkupLoadedCallback);
			}
		});

	};

};

SimpleSignup.LegalTerms.prototype = new SimpleSignup.Core();

siteApp.directive('onErrorSrc', function() {
    return {
        link: function(scope, element, attrs) {
          element.bind('error', function() {
            if (attrs.src != attrs.onErrorSrc) {
              attrs.$set('src', attrs.onErrorSrc);
            }
          });
        }
    }
});


siteApp.directive('autofocus', ['$timeout', function($timeout) {
    return {
        restrict: 'A',
        link: function(scope, element, attrs) {
            if(attrs.autofocus === "true" || attrs.autofocus === true){
                $timeout(function(){
                    element[0].focus();
                });
            } 
        }
    }
}]);
// svu-coupon-card directive
// builds out the coupon card component and all associated functionality
// necessary param is the coupon
// add a saveMetaInfo function param if you need to have functionality when user goes to details page or adds coupon
siteApp.directive('svuCouponCard', function(){
    return {
        replace: true,
        scope: {
            coupon: "=",
            saveMetaInfo: "=",
            isAlwaysButton: "=",
            isFocused: "=",
            stackableFlag: "="
        },
        link: function($scope){
            $scope.getDetailsPageURL = function(couponId){
                return SVUMaster.couponDetailsPath + "." + couponId + ".html";
            };

            $scope.navigateToDetailsSetup = function(){
                if($scope.saveMetaInfo){
                    $scope.saveMetaInfo($scope.coupon.id);
                }
            };
            
            $scope.isPending = function(coupon){
                return coupon.status === "pending";
            };

            $scope.isStackable = function(coupon){
                return coupon.retType === "store";
            };

            $scope.showDaysRemaining = function(coupon){
                return coupon.daysRemaining > -1 && coupon.daysRemaining <= CouponHelper.NUM_REMAINING_TO_SHOW_DAYS_LEFT;
            };
        },
        templateUrl: SVUConstants.PARTIALS_DIR + "cards/coupon-card.html"
    };
});
// svu-recipe-card directive
// builds recipe card, necessary param is recipe
siteApp.directive('svuRecipeCard', function(){
    return {
        replace: true,
        scope: {
            recipe: "="
        },
        link: function($scope){    
            $scope.getDefaultImage = function(){
                return SVUMaster.platformRecipeDefaultImgPath;
            };
            
            $scope.getDetailsPageUrl = function(){
                var returnPath = "";
                if($scope.recipe.brandCode && SVUMaster.showBranding){
                    returnPath = SVUMaster.recipeDetailsPath + "." + $scope.recipe.recipeid + "." + $scope.recipe.brandCode + ".html";
                } else {
                    returnPath = SVUMaster.recipeDetailsPath + "." + $scope.recipe.recipeid + ".html";
                }
                
                return returnPath;
            };
            
            $scope.getRecipeImage = function(){
                return SVUMaster.platformRecipeAssetsPath + "/" + $scope.recipe.recipeimg + ".jpg";
            };
        },
        templateUrl: SVUConstants.PARTIALS_DIR + "cards/recipe-card.html"
    };
});
// svu-article-card directive
siteApp.directive('svuArticleCard', function(){
    return {
        replace: true,
        scope: {
            article: "="
        },
        link: function($scope){
            console.log("-----------------------------------------");
            console.log("returned: " + $scope.article.articleImage);
            console.log("default: " + SVUMaster.defaultArticleImage);
            $scope.article.imageUrl = $scope.article.articleImage || SVUMaster.defaultArticleImage;
            console.log("real: " + $scope.article.imageUrl); 
        },
        templateUrl: SVUConstants.PARTIALS_DIR + "cards/article-card.html"
    };
});
// svu-site-search directive
siteApp.directive('svuStoreCard', function(){
    return {
        replace: true,
        scope: {
            store: "="
        },
        link: function($scope){    
            
        },
        templateUrl: SVUConstants.PARTIALS_DIR + "cards/store-card.html"
    };
});
// svu-site-search directive
// builds out the site search component and associated functionality
siteApp.directive('svuSiteSearch', ['$timeout', '$http', function($timeout, $http){
    return {
        replace: true,
        transclude: true,
        link: function($scope){
            // cleans the authorable search results and makes sure they are in the proper data formats
            var cleanAuthorable = function(authorableSearch){
//                console.log(authorableSearch);
                authorableSearch.searchCategories = JSON.parse(authorableSearch.searchCategories);
                for(var i = 0; i < authorableSearch.searchCategories.length; i++){
                    authorableSearch.searchCategories[i].numVisible = parseInt(authorableSearch.searchCategories[i].numVisible);
                    authorableSearch.searchCategories[i].desktopColumns = parseInt(authorableSearch.searchCategories[i].desktopColumns);
                    authorableSearch.searchCategories[i].tabletColumns = parseInt(authorableSearch.searchCategories[i].tabletColumns);
                    authorableSearch.searchCategories[i].mobileColumns = parseInt(authorableSearch.searchCategories[i].mobileColumns);
                }
//                console.log("authorableSearch", authorableSearch);
                return authorableSearch;
            };
            
            // builds the appropriate request out that will be sent to get site search results
            var buildRequest = function(authorableSearch){
                // grab current keyword first, then set models to match it in case of fresh page load.
            	var keyword = UrlHelper.getUrlParameter("keyword");
                $scope.keywordSearch = keyword;
                $scope.currentSearchKeyword = keyword;
                var categories = authorableSearch.searchCategories;
                var req = {};
                req.keyword = keyword ? keyword : "";
                req.bannerId = SVUMaster.bannerId;
                req.brandOptions = SVUMaster.brandOptions;
                req.rootContentPath = SVUMaster.rootContentPath;
                req.categories = [];
                if(categories){
                    for(var i = 0; i < categories.length; i++){
                        var currentCat = {};
                        currentCat["type"] = categories[i].searchCategory;
                        currentCat["visible"] = categories[i].numVisible;
                        req.categories.push(currentCat);
                    }
                }
                return req;
            };
            
            // once the response has come in, combine the data with the authorable portion of 
            // the search to have one specific easy to read data model.
            var buildCombinedResults = function(data, authorableSearch){
//                console.log("combined", authorableSearch);
//                console.log("data", data);
                var combinedResults = {};
                combinedResults.count = data.count;
                combinedResults.categories = [];
                for(var i = 0; i < data.categories.length; i++){
                    var currentBuild = {};
                    var currentData = data.categories[i];
                    currentBuild.type = currentData.type;
                    currentBuild.count = currentData.count;
                    currentBuild.results = currentData.results;
                    for(var j = 0; j < authorableSearch.searchCategories.length; j++){
                        var currentAuthorable = authorableSearch.searchCategories[j];
                        if(currentAuthorable.searchCategory === currentData.type){
                            currentBuild.mobileColumns = currentAuthorable.mobileColumns;
                            currentBuild.tabletColumns = currentAuthorable.tabletColumns;
                            currentBuild.desktopColumns = currentAuthorable.desktopColumns;
                            currentBuild.displayName = currentAuthorable.searchDisplayName;
                        }
                    }
                    combinedResults.categories.push(currentBuild);
                }
//                console.log("combinedResults", combinedResults);
                return combinedResults;
            };
            
            $scope.equalizeContainers = function(){
                $timeout(function(){
                    PageHelper.equalizeHeights($(".coupon-card"));
                }, 1000);
            };
            
            // make actual request and get the response for the site search
            $scope.makeRequest = function(request){
                //ajax and error checking
                // REAL DATA --------------------------------------------------------------
                $http({
	                url: "/services/sitesearch/search",
	                method: "POST",
	                data: request,
                    headers: {
                        'Content-Type': 'application/json; charset=utf-8'
                    }
	            }).then(function (response) {
                    if(response.data && response.data.actionSucceeded){
                        $scope.allItems = buildCombinedResults(response.data.data, $scope.authorableInfo);
                    } else {
                        console.log("error loading site search: ", response);
                    }
                    $scope.showLoading = false;
                    $scope.equalizeContainers();
	            });
                // END REAL DATA --------------------------------------------------------------
//                
//                // MOCK DATA ---------------------------------------------------------
//                console.log("Making request to /services/sitesearch/search: ", request);
//                $timeout(function(){
//                    var response = {
//                        actionSucceeded: true,
//                        message: "",
//                        data: {
//                            count: 15,
//                            categories: [
//                                {
//                                    type: 'coupons',
//                                    count: 12,
//                                    results: [
//                                        {
//                                        "id": "4100010042310182017",
//                                        "cardable": true,
//                                        "categories": [{"decription": "Beverages"}],
//                                        "channel": "Circular",
//                                        "retType": "store",
//                                        "displayName": "Florida's Natural Orange or Ruby Red Grapefruit Juice",
//                                        "displayValue": "0",
//                                        "endOn": "10/18/17",
//                                        "hasLegalTerms": true,
//                                        "linkURL": "",
//                                        "imageURL": "https://f.wishabi.net/page_pdf_images/4960924/7e4c6ff6-9f05-11e7-bfaf-0e77cc72dc25/x_large",
//                                        "onCard": false,
//                                        "onList": false,
//                                        "printable": false,
//                                        "description": " 59 oz",
//                                        "redeemed": false,
//                                        "savings": "2.88",
//                                        "startOn": "10/05/17",
//                                        "target": false,
//                                        "valasisofferid": "",
//                                        "value": "0",
//                                        "daysRemaining": 1,
//                                        "daysRemainingDisplay": 1,
//                                        "status": "active"
//                                        }
//                                    ]
//                                },
//                                {
//                                    type: 'recipes',
//                                    count: 3,
//                                    results: [{
//                                        "recipeimg": "img_7089_6537",
//                                        "recipename": "'Drunken' Mug Cakes (Panetela 'Borracha' en Taza Facil)",
//                                        "recipeid": 89703
//                                        },
//                                        {
//                                        "recipeimg": "img_6505_4941",
//                                        "recipename": "'Flower Pot' Oatmeal Cookies",
//                                        "recipeid": 89704
//                                        },
//                                        {
//                                        "recipeimg": "img_6575_5151",
//                                        "recipename": "'Key Lime' Pudding",
//                                        "recipeid": 89705
//                                        }]
//                                }
//                            ]
//                        }
//                    }
//                    $scope.allItems = buildCombinedResults(response.data, $scope.authorableInfo);
//                    $scope.showLoading = false;
//                }, 3000);
//                // END MOCK DATA ---------------------------------------------------------
            };
            
            // clears filters and sets all items as the only active filter
            $scope.clearFilters = function(){
                $scope.activeFilters.allItems = true;
                $scope.activeFilters.clearFilterVisible = false;
                $scope.activeFilters.clearFilter = false;
                for(var key in $scope.activeFilters.filterable){
                    $scope.activeFilters.filterable[key] = false;
                }
            };
            
            // actual filter used to determine if categories are visible as sections in the site search
            $scope.filterCategories = function(input){
                // default
                var ret = false;
                // if all items, then everything should be visible, otherwise actually return the value of that category
                if($scope.activeFilters.allItems){
                    ret = true;
                } else {
                    ret = $scope.activeFilters.filterable[input.type];
                }
                return ret;
            };
            
            // call when filters change to make sure the models match business requirements.
            // all items checked if no filter active, unchecked once anything else is checked
            // clear filters visible if 2+ filters active
            $scope.filterItems = function(){
                var itemsSelected = 0;
                for(var key in $scope.activeFilters.filterable){
                    if($scope.activeFilters.filterable[key]){
                        $scope.activeFilters.allItems = false;
                        itemsSelected++;
                    }
                }
                if(!itemsSelected || $scope.activeFilters.allItems){
                    $scope.clearFilters();
                }
                
                $scope.activeFilters.clearFilterVisible = itemsSelected > 1;
                $scope.equalizeContainers();
            };
            
            $scope.submitSearch = function(){
                var replacedPath = window.location.pathname + UrlHelper.changeKeyValueInQueryString(window.location.search, "keyword", $scope.keywordSearch);
                history.replaceState({}, document.title, replacedPath);
                $scope.newSearch();
            };
            
            // starts a new search call
            $scope.newSearch = function(){
                $scope.showLoading = true;
                $scope.clearFilters();
                var request = buildRequest($scope.authorableInfo);
                var response = $scope.makeRequest(request);
            };
            
            // setup on page load to make some default ready to go
            $scope.initialSetup = function(){
                $scope.allItems = [];
                $scope.activeFilters = {};
                $scope.activeFilters.allItems = true;
                $scope.activeFilters.clearFilterVisible = false;
                $scope.activeFilters.clearFilter = false;
                $scope.activeFilters.filterable = {};
                for(var i = 0; i < authorableSearch.searchCategories.length; i++){
                    $scope.activeFilters.filterable[authorableSearch.searchCategories[i].type] = false;
                }
            };
            
            // gets the 'view more results' urls for each category -- kind of hardcoded
            $scope.getMoreResultsUrl = function(categoryType, addKeyword){
                var extension = ".html";
                if($scope.keywordSearch && addKeyword){
                    extension = ".html?keyword=" + $scope.keywordSearch;
                } 
                var moreResultsUrl = "";
                switch(categoryType){
                    case "coupons":
                        moreResultsUrl = SVUMaster.couponsPath;
                        // have this line until we are able to standardize this parameter on keyword
                        if(addKeyword && $scope.keywordSearch){
                            extension = ".html?searchText=" + $scope.keywordSearch;
                        }
                        break;
                    case "recipes":
                        moreResultsUrl = SVUMaster.recipesPath;
                        break;
                    case "articles":
                        moreResultsUrl = SVUMaster.articlesPath;
                        break;
                    case "stores":
                        moreResultsUrl = SVUMaster.storesPath;
                        break;
                    default: 
                        break;
                }
                return moreResultsUrl + extension;
            };
            
            // FLOW OF EXECUTION
            //------------------------------------------------------------------------------
            // authorableSearch is a global from sightly injection
            $scope.authorableInfo = cleanAuthorable(authorableSearch);
            $scope.initialSetup();
            $scope.newSearch();
        },
        templateUrl: function(elems,attrs){
            return SVUConstants.PARTIALS_DIR + "misc/site-search.html";
        }
    };
}]);
// svu-accordion directive
// creates an accordion component, where you include the contents in the slot between the directive element
siteApp.directive('svuAccordion', ['$http', '$sce', function($http, $sce){
    return {
        replace: true,
        transclude: true,
        scope: {
            svuTitle: "@",
            svuIsActive: "@"
        },
        link: function($scope){
            $scope.expanded = SVUBase.isBooleanTrue($scope.svuIsActive);
            // build the icons out
            $scope.expandedIcon = "";
            $scope.notExpandedicon = "";
						$scope.expandAccordion = function() {
							$scope.expanded = !$scope.expanded;
						};
            $http({
                url: PageHelper.SVGMapping["caret-up"],
                method: "GET"
            }).success(function (response) {
                $scope.expandedIcon = response;
            });
            $http({
                url: PageHelper.SVGMapping["caret-down"],
                method: "GET"
            }).success(function (response) {
                $scope.notExpandedIcon = response;
            });
        },
        templateUrl: SVUConstants.PARTIALS_DIR + "layouts/accordion.html"
    };
}]);
// svu-add-coupon-button directive
// houses all the functionality needed to add a coupon to a customer card as long as correct
// parameters are passed -- necessary are onCard, couponId, couponDisplayName
// add a saveMetaInfo function param if you need functionality on adding coupon/changing page
siteApp.directive('svuAddCouponButton', function(){
    return {
        replace: true,
        scope: {
            onCard: "=",
            couponId: "@",
            couponDisplayName: "@",
            saveMetaInfo: "=",
            isAlwaysButton: "="
        },
        link: function($scope){
            // begins call to add item and routes to appropriate places
            $scope.addItem = function(){
                // save the lazy loaded information to return to same spot if they aren't logged in when
                // they try to add the coupon since the page will reload post login
                if(!UserHelper.isLoggedIn() && $scope.saveMetaInfo){
                    $scope.saveMetaInfo($scope.couponId);
                }
                $scope.couponIsAdding = true;
                CouponHelper.addCouponClicked($scope.couponId, $scope.couponDisplayName, CouponHelper.TYPES.DIGITAL, CouponHelper.genericAddToListCallback, $scope.couponsCardCallback, $scope.couponsAddSetup, $scope);
            };
            
            // handles error messaging and success scenarios
            $scope.couponsCardCallback = function(isSuccess, couponId, data){
                $scope.couponIsAdding = false;
                if(isSuccess){
                    $scope.onCard = true;
                } else {
                	if(confirm(CouponHelper.ERROR_ADDING_TO_CARD_MSG)){
                		location.reload();
                	}
                }
            };
            
            // changes state right before adding coupon
            $scope.couponsAddSetup = function(couponId){
                if($scope.onCard){
                    CouponHelper.stopAddingCoupon = true;
                } else {
                    $scope.couponIsAdding = true;
                }
            };
            
            // flow of execution ----------------------------------------------------------------------------------
            // set default couponIsAdding to not show this state on load
            $scope.couponIsAdding = false;
            
            // get couponId from the URL to see if user is trying to add coupon
            var couponInfo = SVUBase.getSessionStateObj(CouponHelper.KEY_COUPON_ADDED);
            if(couponInfo && (couponInfo[CouponHelper.KEY_COUPON_ADDED_ID] === $scope.couponId)){
                CouponHelper.tryToAddLoginCoupon(CouponHelper.genericAddToListCallback, $scope.couponsCardCallback, $scope.couponsAddSetup, $scope);
            }
        },
        templateUrl: SVUConstants.PARTIALS_DIR + "misc/add-coupon-button.html"
    };
});
angular.module('siteApp').controller('ShoppingListCtrl', ['$scope', '$http',
	function ($scope, $http) {
		
		// Hides sign in prompt when logged in.
		$scope.isLoggedIn = UserHelper.isLoggedIn;
		
		var listenForChanges = function(isAuthorized){
            if(isAuthorized){
                FirebaseHelper.isAuthorized = true;
                var activeListRef = FirebaseHelper.getActiveListReference();
                activeListRef.once("value", function(shoppingList) {
                    $scope.$apply(function() {
                        $scope.shoppingListItems = shoppingList.val();
//                        console.log($scope.shoppingListItems);
                        FirebaseHelper.currentListItems = shoppingList.val();
                    });
                });

                activeListRef.on('value', function(field){
                    $scope.shoppingListItems = field.val();
//                    console.log($scope.shoppingListItems);
                    FirebaseHelper.currentListItems = field.val();
                });
            }
		}
        
        // Show the shoppinglist header if object has content.
		$scope.showHeader = function() {
			var shouldShow = false;
			for (var key in $scope.shoppingListItems) {
				if ($scope.shoppingListItems.hasOwnProperty(key)) {
					shouldShow = true;
				}
			}
			return shouldShow;
		};
        
        $scope.addManualItem = function(item, itemQuantity){
            FirebaseHelper.addManualItem(item, itemQuantity);
            $scope.shoppingListItem = '';
            $scope.shoppingListQuantity = null;
        };

		$scope.saveItem = function(itemKey, itemVal, item) {
			var editItemName = itemVal.item_name;
			var editItemQuantity = itemVal.quantity;

			var itemRef = FirebaseHelper.getItemReference(itemKey);
			itemRef.update({
				"item_name": editItemName,
				"quantity": parseInt(editItemQuantity),
                "modified_date": firebase.database.ServerValue.TIMESTAMP
			});
			item.editItem = !item.editItem;
		};
		
		// Deletes all shopping list items.
		$scope.deleteAllItems = function() {
			//console.log($scope.shoppingListItems);
			for (var key in $scope.shoppingListItems) {
				$scope.shoppingListItems [key] = null;
			}
			var listRef = FirebaseHelper.getActiveListReference();
			listRef.update($scope.shoppingListItems);	
			//console.log($scope.shoppingListItems);
		}
        
        $scope.getFullListPath = function(){
            return PageHelper.resolvePath(SVUMaster.shoppingListPath ? SVUMaster.shoppingListPath + ".html" : "#");
        };
		
		// Deletes a single shopping list item.
		$scope.deleteItem = FirebaseHelper.removeItem;
        
        
    	// NOT USED CURRENTLY
		// Creates a new shopping list
//		$scope.createList = function() {
//			console.log("item: ", $scope.shoppingListName);
//			var listRef = firebase.database().ref("/shopping_lists/" + FirebaseHelper.shoppingUser.userId).push();
//			var list = {
//				created_by: FirebaseHelper.shoppingUser.userId,
//				create_date: firebase.database.ServerValue.TIMESTAMP,
//				modified_date: firebase.database.ServerValue.TIMESTAMP,
//				list_name: $scope.shoppingListName
//			};
//			listRef.set(list);
//		};
//
//		Deletes the shopping list
//			$scope.deleteList = function(listKey) {
//			console.log("elete List");
//			var listRef = firebase.database().ref("/shopping_lists/" + FirebaseHelper.shoppingUser.userId + "/" + listKey);
//			listRef.remove();
//		}
        
        
        // FLOW OF EXECUTION --------------------------------------------------------------------------
		$scope.shoppingListItems = {};
		
		// listen for any authorization event changes, 
		// then call functionality based on if user is authenticated or not
        if(FirebaseHelper.isTurnedOn()){
            FirebaseHelper.initializeApplication();
            firebase.auth().onAuthStateChanged(function(user){
                FirebaseHelper.handleAuthState(user, listenForChanges);
            });
        }
	}
]);
siteApp.filter('html', ['$sce', function ($sce) {
    return function (text) {
        return $sce.trustAsHtml(text);
    };
}]);

siteApp.filter('offset', function () {
    return function (input, start) {
        if (!input || !input.length) {
            return;
        }
        start = parseInt(start, 10);
        return input.slice(start);
    };
});

siteApp.filter('resolvePath', function () {
    return function (link) {
        return PageHelper.resolvePath(link);
    };
});
//keeps old IE from failing
if (!window.console) {
    console = {};
    console.log = function () {};
}

if (!String.prototype.startsWith) {
    String.prototype.startsWith = function(searchString, position) {
        position = position || 0;
        return this.indexOf(searchString, position) === position;
    };
}

if(!String.prototype.endsWith){
    String.prototype.endsWith = function(suffix) {
        return this.indexOf(suffix, this.length - suffix.length) !== -1;
    };
}

// IE 8 polyfill
if (!window.location.origin) {
    window.location.origin = window.location.protocol + "//" + window.location.hostname + (window.location.port ? ':' + window.location.port : '');
}

$(document).ready(function() {
    /*====================================================================================
    LISTENERS
    ====================================================================================*/
    // make sure disabled things dont do anything
    $('body').on('click', '.disabled, [disabled]', function(e) {
		e.preventDefault();
        e.stopImmediatePropagation();
        e.stopPropagation();
	});

	// listens for a keydown event to prevent everything but numbers in number input
    // since number input isnt supported everywhere and defaults to text input, and
    // you and can't just regex the value since value is empty in number
    // input field if invalid.  needed for mobile number keypad
	$(document).on('keydown', '[type="number"], [type="tel"]', function(e){
        return FormHelper.isNumberKey(e) || FormHelper.isCopyPasteSelect(e) || FormHelper.isMovementKey(e);
    });
    
    // slices off input that goes beyond maxlength since not all input items utilize maxlength normally
    $(document).on('input', '[maxlength], [data-maxlength]', function(e){
        FormHelper.ensureMaxLength(e.target);
    });
    
    // adds jumpable handlers whenever someone inputs into an input that has a maxlength
    $(document).on('input', '[data-jumpable] input[maxlength], [data-jumpable] input[data-maxlength]', function(e){
        FormHelper.addJumpableHandlers(e.target);
    });
    
    // validates input on any input event, and also on initial focus
    $(document).on('focus input change', '[data-validation]', function(e){
        FormHelper.validateInput(e.target);
    });
    
    // validates input on any blur event, which may have additional effects
    $(document).on('blur', '[data-validation]', function(e){
        FormHelper.validateInputBlur(e.target);
    });

    // Mobile Search Toggle
    $('.search-button').on('click', function(e){
        $(".mobile_search_container .searchContainer").fadeToggle(500);
    });
    
    // for mobile accordion
    $('.subMenuToggle').on("click touchend", function (event) {
        event.preventDefault();
        $(this).closest('li').find(".sub-menu").slideToggle();
        $(this).closest('a').toggleClass('active-sub-menu');
        if ($(this).html() === "+") {
            $(this).html('-');
        } else {
            $(this).html('+');
        }
		consol.log('clicked');
    });
    
    // for mobile accordion Banner Sites
    $('.subMenuToggleBanner').on("click touchend", function(event) {
        event.preventDefault();
        $(this).closest('li').find(".sub-menu").slideToggle();
        if ($(this).closest('li a').hasClass('active-sub-menu')) {
            $(this).load(PageHelper.SVGMapping["caret-down"]);
        } else {
            $(this).load(PageHelper.SVGMapping["caret-up"]);
        }
        $(this).closest('a').toggleClass('active-sub-menu');
    });
	
		var mainMenuAndSubMenuActive = false;
		$("button.menu-down-arrow").on("click", function (e) {
			mainMenuAndSubMenuActive = !mainMenuAndSubMenuActive;
			var self = this;
			setTimeout(function(){
				e.preventDefault();
				if (mainMenuAndSubMenuActive) {
					$(self).parent(".has-submenu").addClass("active-mainmenu");
					$(self).siblings(".sub-menu").addClass("active-submenu");
					$(self).siblings(".sub-menu").removeClass("close-submenu");
					$(self).siblings(".has-submenu a").attr("aria-expanded", "true");
					$(self).attr("aria-expanded", "true");
				} else {
					$(self).parent(".has-submenu").removeClass("active-mainmenu");
					$(self).siblings(".sub-menu").removeClass("active-submenu");
					$(self).siblings(".sub-menu").addClass("close-submenu");
					$(self).siblings(".has-submenu a").attr("aria-expanded", "false");
					$(self).attr("aria-expanded", "false");
				}
				var lastLink = $(".active-submenu li a").last();
				$(lastLink).on("focus", function (e) {
					$(lastLink).focusout(function() {
						mainMenuAndSubMenuActive = false;
						$(".has-submenu.active-mainmenu").removeClass("active-mainmenu");
						$(".sub-menu").removeClass("active-submenu");
						$(".has-submenu a").attr("aria-expanded", "false");
						$(".has-submenu button.menu-down-arrow").attr("aria-expanded", "false");
					});
				});
			});				
		});
		$('.has-submenu').on('mouseleave focusout', function(e) {
			$(this).find('.close-submenu').removeClass('close-submenu');
		});
		$(document).on("click", function () {
				var activeMainMenu = $(".has-submenu.active-mainmenu");
				if ($(activeMainMenu)) {
					$(".has-submenu.active-mainmenu").removeClass("active-mainmenu");
					$(".sub-menu").removeClass("active-submenu");
					$(".has-submenu a").attr("aria-expanded", "false");
					$(".has-submenu button.menu-down-arrow").attr("aria-expanded", "false");
				};
		});
		// for accordion focus
		$(document).on('click', 'a.accordion-tab', function(){
			var accordionContent = $('.svu-accordion-content a').length;
			var isExpanded = $('a.accordion-tab').attr('aria-expanded');
			for (var i = 0; i < accordionContent; i++) {
				if (isExpanded === 'false') {
					$('.svu-accordion-content a').attr('tabindex','-1');
				} else {
					$('.svu-accordion-content a').removeAttr('tabindex');
				}
			}
		});
    
    $(document).on("click touchend", '.logout-button', function (event) {
        Granite.csrf.refreshToken();
		event.preventDefault();
        var resource = $(event.target).data('resource');
        if(FirebaseHelper.isTurnedOn()){
            firebase.auth().signOut().then(function() {
                FirebaseHelper.isAuthorized = false;
                // Sign-out successful.
              }, function(error){
                // an error happened
            });
        }
		
        var ajaxData = {
            "resource": resource
        };
        CustomerInformation.logout(ajaxData).then(function(res){
            
            if(typeof resource === "undefined")
            {
                window.location = "/index.html";
            }
            else
            {
            	window.location = resource;
            }
            
        });
//        
        

//        $.ajax({
//            url: '/services/account/logout.html',
//            cache: false,
//            type: 'POST',
//            data: ajaxData,
//            success: function (data) {
//                window.location = resource;
//            },
//            error: function (jqXHR, textStatus, errorThrown) {
//               // alert("An error has occurred while trying to log you out of your account.");
//            }
//        });
    });
    
    // for the mobile menu on new banner sites to properly show/stop scrolling, for opening, closing, and resizing
    $(document).on('opened.zf.offcanvas', function(){
        SVUMisc.setMobileVisible();
		console.log("offcanvas is OPEN");
    });

    $(document).on('closed.zf.offcanvas', function () {
        $("div.page_wrapper.widetemplate").css("overflow","auto");
		console.log("offcanvas is CLOSED");
    });
    
    $(window).on("resize", function(){
        if($(".widetemplate #offCanvas").hasClass("is-open")){
            SVUMisc.setMobileVisible();
        }
    });
    
    // add item to shopping list
    $(document).on('submit', '#add-list-item', function (event) {
        event.preventDefault();        
        var itemText = $('#custom-item-name').val();
        if (itemText) {
            ShoppingListHelper.addItemToFullList(itemText, $('#item-quantity').val());
            $('#custom-item-name').focus();
        }
    });

    // print shopping list
    $('.clear-shopping-list').on('click', '.printList', function (event) {
        event.preventDefault();
        window.print();
    });
    
    // this is to update the circles in the iframe(after it has loaded) if the list is modified on the shopping-list page.
    // don't ask about the setTimeout, just kind of needs to be there.  Too many weird async operations going on here 
    // between the firebase authorization, the shopping list JS async loading, and the shopping list itself actually loading, all 
    // on page load.
    $(window).on("window:loaded", function() {
      setTimeout(function(){
        ShoppingListHelper.refreshShoppingListWidget();
      }, 1000)
    });
    
    // change the color accessibility state
    $(".accessibilityToggle").on('click', function (e) {
		e.preventDefault();
		if ($.cookie('accessibility-color') !== 'true') {
			$.cookie('accessibility-color', 'true');
		} else {
			$.removeCookie('accessibility-color');
		}
		PageHelper.accessibilityToggle();
	});

    /*====================================================================================
    FLOW OF EXECUTION
    ====================================================================================*/
    // add a hover/focus state above links that open in new windows
    $('a[target="_blank"]').each(function(index, elem){
        $(elem).html($(elem).html() + "<span class='new-window-warn'>Opens in a new window</span>");
    });

    $('.header_container .navigation_links li:has(ul)').doubleTapToGo();

    // fires login ajax thingy in header
    PageHelper.loginWidgetAjax();
    
    // toggles accessibility color mode based on cookie
    PageHelper.accessibilityToggle();

    if (!Modernizr.input.placeholder) {
        SVUMisc.placeHolder();
    }
    
    // handle new social account signup, but only if it isn't happening through a coupon, since that needs to be routed through a coupon call first
    // and will handle that scenario
    if(UserHelper.isSocialSignup() && !SVUBase.getSessionStateObj(CouponHelper.KEY_COUPON_ADDED)){
        UserHelper.handleSocialSignup();
    }
  
    // handle new social signin, but only if it isn't happening through a coupon, since that needs to be routed through a coupon call first
    // and will handle that scenario
    if(UserHelper.isNewSocialSignin() && !SVUBase.getSessionStateObj(CouponHelper.KEY_COUPON_ADDED)){
        UserHelper.handleSocialSignin();
    }
	
	// Tooltip
	$('body').on('click', '.tool-tip-group', function(e) {
		e.preventDefault();
		var tooltipContent = $('.tool-tip-content', this);
		var tooltipArrow = $('.arrow', this);
		var tooltipIcon = $('.tool-tip-icon', this);
		tooltipContent.toggle();
		tooltipArrow.toggle();
		tooltipIcon.focusout(function() {
			tooltipContent.hide();
			tooltipArrow.hide();
		});
		
		var e = document.querySelector('.tool-tip-group');
		var bounding = e.getBoundingClientRect();
		//console.log(bounding.top);
		if(bounding.top < 150) {
			$('.tool-tip-group').addClass('bottom');
			$('.tool-tip-group').removeClass('top');
		} else {
			$('.tool-tip-group').addClass('top');
			$('.tool-tip-group').removeClass('bottom');
		};
	});
    
    FirebaseHelper.initializeApplication();
	
	ModalHelper.focusLastLinkClicked();
    
    // makes sure coupons get aligned on initial page load, should be okay after that.
    setTimeout(function(){
        if($(".coupon-card").length){
            PageHelper.equalizeHeights($(".coupon-card"))
        }
    }, 5000);
});
// svu-salsifyproduct-card directive
// builds salsifyproduct card, necessary param is salsifyproduct
siteApp.directive('svuSalsifyproductCard', function(){
    return {
        replace: true,
        scope: {
            salsifyproduct: "=",
            salsifyproductconfig:"="
        },
        link: function($scope){    
            $scope.getDefaultImage = function(){
                return $scope.salsifyproductconfig.defaultImagePath;
            };

             $scope.getDetailsPageUrl = function(){
                var returnPath = "";
                if($scope.salsifyproduct.brandName){
                	returnPath = $scope.salsifyproductconfig.productDetailsPath +"."+$scope.salsifyproduct.productNameWeb +"-"+$scope.salsifyproduct.upc +".html";
                }
                return returnPath;
            };
            
            $scope.getSalsifyProductImage = function(){
                return $scope.salsifyproduct.imageUrl;
            };
            
        },
        templateUrl: SVUConstants.PARTIALS_DIR + "cards/salsifyproduct-card.html"
    };
});
/*! JsBarcode v3.6.0 | (c) Johan Lindell | MIT license */
!function(t){function e(r){if(n[r])return n[r].exports;var o=n[r]={i:r,l:!1,exports:{}};return t[r].call(o.exports,o,o.exports,e),o.l=!0,o.exports}var n={};return e.m=t,e.c=n,e.i=function(t){return t},e.d=function(t,e,n){Object.defineProperty(t,e,{configurable:!1,enumerable:!0,get:n})},e.n=function(t){var n=t&&t.__esModule?function(){return t["default"]}:function(){return t};return e.d(n,"a",n),n},e.o=function(t,e){return Object.prototype.hasOwnProperty.call(t,e)},e.p="",e(e.s=42)}([function(t,e){"use strict";function n(t,e){if(!(t instanceof e))throw new TypeError("Cannot call a class as a function")}Object.defineProperty(e,"__esModule",{value:!0});var r=function o(t,e){n(this,o),this.data=t,this.text=e.text||t,this.options=e};e["default"]=r},function(t,e){"use strict";function n(t,e){if(!(t instanceof e))throw new TypeError("Cannot call a class as a function")}Object.defineProperty(e,"__esModule",{value:!0});var r=function(){function t(){n(this,t),this.startBin="101",this.endBin="101",this.middleBin="01010",this.Lbinary=["0001101","0011001","0010011","0111101","0100011","0110001","0101111","0111011","0110111","0001011"],this.Gbinary=["0100111","0110011","0011011","0100001","0011101","0111001","0000101","0010001","0001001","0010111"],this.Rbinary=["1110010","1100110","1101100","1000010","1011100","1001110","1010000","1000100","1001000","1110100"]}return t.prototype.encode=function(t,e,n){var r="";n=n||"";for(var o=0;o<t.length;o++)"L"==e[o]?r+=this.Lbinary[t[o]]:"G"==e[o]?r+=this.Gbinary[t[o]]:"R"==e[o]&&(r+=this.Rbinary[t[o]]),o<t.length-1&&(r+=n);return r},t}();e["default"]=r},function(t,e,n){"use strict";function r(t){return t&&t.__esModule?t:{"default":t}}function o(t,e){if(!(t instanceof e))throw new TypeError("Cannot call a class as a function")}function i(t,e){if(!t)throw new ReferenceError("this hasn't been initialised - super() hasn't been called");return!e||"object"!=typeof e&&"function"!=typeof e?t:e}function a(t,e){if("function"!=typeof e&&null!==e)throw new TypeError("Super expression must either be null or a function, not "+typeof e);t.prototype=Object.create(e&&e.prototype,{constructor:{value:t,enumerable:!1,writable:!0,configurable:!0}}),e&&(Object.setPrototypeOf?Object.setPrototypeOf(t,e):t.__proto__=e)}function u(t,e){for(var n=0;n<e;n++)t="0"+t;return t}Object.defineProperty(e,"__esModule",{value:!0});var s=n(0),c=r(s),f=function(t){function e(n,r){return o(this,e),i(this,t.call(this,n,r))}return a(e,t),e.prototype.encode=function(){for(var t="110",e=0;e<this.data.length;e++){var n=parseInt(this.data[e]),r=n.toString(2);r=u(r,4-r.length);for(var o=0;o<r.length;o++)t+="0"==r[o]?"100":"110"}return t+="1001",{data:t,text:this.text}},e.prototype.valid=function(){return this.data.search(/^[0-9]+$/)!==-1},e}(c["default"]);e["default"]=f},function(t,e){"use strict";function n(t,e){var n,r={};for(n in t)t.hasOwnProperty(n)&&(r[n]=t[n]);for(n in e)e.hasOwnProperty(n)&&"undefined"!=typeof e[n]&&(r[n]=e[n]);return r}Object.defineProperty(e,"__esModule",{value:!0}),e["default"]=n},function(t,e,n){"use strict";function r(t){return t&&t.__esModule?t:{"default":t}}function o(t,e){if(!(t instanceof e))throw new TypeError("Cannot call a class as a function")}function i(t,e){if(!t)throw new ReferenceError("this hasn't been initialised - super() hasn't been called");return!e||"object"!=typeof e&&"function"!=typeof e?t:e}function a(t,e){if("function"!=typeof e&&null!==e)throw new TypeError("Super expression must either be null or a function, not "+typeof e);t.prototype=Object.create(e&&e.prototype,{constructor:{value:t,enumerable:!1,writable:!0,configurable:!0}}),e&&(Object.setPrototypeOf?Object.setPrototypeOf(t,e):t.__proto__=e)}Object.defineProperty(e,"__esModule",{value:!0});var u=n(0),s=r(u),c=function(t){function e(n,r){o(this,e);var a=i(this,t.call(this,n.substring(1),r));a.bytes=[];for(var u=0;u<n.length;++u)a.bytes.push(n.charCodeAt(u));return a.encodings=[740,644,638,176,164,100,224,220,124,608,604,572,436,244,230,484,260,254,650,628,614,764,652,902,868,836,830,892,844,842,752,734,590,304,112,94,416,128,122,672,576,570,464,422,134,496,478,142,910,678,582,768,762,774,880,862,814,896,890,818,914,602,930,328,292,200,158,68,62,424,412,232,218,76,74,554,616,978,556,146,340,212,182,508,268,266,956,940,938,758,782,974,400,310,118,512,506,960,954,502,518,886,966,668,680,692,5379],a}return a(e,t),e.prototype.encode=function(){var t,e=this.bytes,n=e.shift()-105;if(103===n)t=this.nextA(e,1);else if(104===n)t=this.nextB(e,1);else{if(105!==n)throw new f;t=this.nextC(e,1)}return{text:this.text==this.data?this.text.replace(/[^\x20-\x7E]/g,""):this.text,data:this.getEncoding(n)+t.result+this.getEncoding((t.checksum+n)%103)+this.getEncoding(106)}},e.prototype.getEncoding=function(t){return this.encodings[t]?(this.encodings[t]+1e3).toString(2):""},e.prototype.valid=function(){return this.data.search(/^[\x00-\x7F\xC8-\xD3]+$/)!==-1},e.prototype.nextA=function(t,e){if(t.length<=0)return{result:"",checksum:0};var n,r;if(t[0]>=200)r=t[0]-105,t.shift(),99===r?n=this.nextC(t,e+1):100===r?n=this.nextB(t,e+1):98===r?(t[0]=t[0]>95?t[0]-96:t[0],n=this.nextA(t,e+1)):n=this.nextA(t,e+1);else{var o=t[0];r=o<32?o+64:o-32,t.shift(),n=this.nextA(t,e+1)}var i=this.getEncoding(r),a=r*e;return{result:i+n.result,checksum:a+n.checksum}},e.prototype.nextB=function(t,e){if(t.length<=0)return{result:"",checksum:0};var n,r;t[0]>=200?(r=t[0]-105,t.shift(),99===r?n=this.nextC(t,e+1):101===r?n=this.nextA(t,e+1):98===r?(t[0]=t[0]<32?t[0]+96:t[0],n=this.nextB(t,e+1)):n=this.nextB(t,e+1)):(r=t[0]-32,t.shift(),n=this.nextB(t,e+1));var o=this.getEncoding(r),i=r*e;return{result:o+n.result,checksum:i+n.checksum}},e.prototype.nextC=function(t,e){if(t.length<=0)return{result:"",checksum:0};var n,r;t[0]>=200?(r=t[0]-105,t.shift(),n=100===r?this.nextB(t,e+1):101===r?this.nextA(t,e+1):this.nextC(t,e+1)):(r=10*(t[0]-48)+t[1]-48,t.shift(),t.shift(),n=this.nextC(t,e+1));var o=this.getEncoding(r),i=r*e;return{result:o+n.result,checksum:i+n.checksum}},e}(s["default"]),f=function(t){function e(){o(this,e);var n=i(this,t.call(this));return n.name="InvalidStartCharacterException",n.message="The encoding does not start with a start character.",n}return a(e,t),e}(Error);e["default"]=c},function(t,e){"use strict";function n(t){for(var e=0,n=0;n<t.length;n++){var r=parseInt(t[n]);e+=(n+t.length)%2===0?r:2*r%10+Math.floor(2*r/10)}return(10-e%10)%10}function r(t){for(var e=0,n=[2,3,4,5,6,7],r=0;r<t.length;r++){var o=parseInt(t[t.length-1-r]);e+=n[r%n.length]*o}return(11-e%11)%11}Object.defineProperty(e,"__esModule",{value:!0}),e.mod10=n,e.mod11=r},function(t,e){"use strict";function n(t,e){if(!(t instanceof e))throw new TypeError("Cannot call a class as a function")}function r(t,e){if(!t)throw new ReferenceError("this hasn't been initialised - super() hasn't been called");return!e||"object"!=typeof e&&"function"!=typeof e?t:e}function o(t,e){if("function"!=typeof e&&null!==e)throw new TypeError("Super expression must either be null or a function, not "+typeof e);t.prototype=Object.create(e&&e.prototype,{constructor:{value:t,enumerable:!1,writable:!0,configurable:!0}}),e&&(Object.setPrototypeOf?Object.setPrototypeOf(t,e):t.__proto__=e)}Object.defineProperty(e,"__esModule",{value:!0});var i=function(t){function e(o,i){n(this,e);var a=r(this,t.call(this));return a.name="InvalidInputException",a.symbology=o,a.input=i,a.message='"'+a.input+'" is not a valid input for '+a.symbology,a}return o(e,t),e}(Error),a=function(t){function e(){n(this,e);var o=r(this,t.call(this));return o.name="InvalidElementException",o.message="Not supported type to render on",o}return o(e,t),e}(Error),u=function(t){function e(){n(this,e);var o=r(this,t.call(this));return o.name="NoElementException",o.message="No element to render on.",o}return o(e,t),e}(Error);e.InvalidInputException=i,e.InvalidElementException=a,e.NoElementException=u},function(t,e){"use strict";function n(t){var e=["width","height","textMargin","fontSize","margin","marginTop","marginBottom","marginLeft","marginRight"];for(var n in e)e.hasOwnProperty(n)&&(n=e[n],"string"==typeof t[n]&&(t[n]=parseInt(t[n],10)));return"string"==typeof t.displayValue&&(t.displayValue="false"!=t.displayValue),t}Object.defineProperty(e,"__esModule",{value:!0}),e["default"]=n},function(t,e){"use strict";Object.defineProperty(e,"__esModule",{value:!0});var n={width:2,height:100,format:"auto",displayValue:!0,fontOptions:"",font:"monospace",text:void 0,textAlign:"center",textPosition:"bottom",textMargin:2,fontSize:20,background:"#ffffff",lineColor:"#000000",margin:10,marginTop:void 0,marginBottom:void 0,marginLeft:void 0,marginRight:void 0,valid:function(){}};e["default"]=n},function(t,e,n){"use strict";function r(t){return t&&t.__esModule?t:{"default":t}}function o(t,e){return e.height+(e.displayValue&&t.text.length>0?e.fontSize+e.textMargin:0)+e.marginTop+e.marginBottom}function i(t,e,n){if(n.displayValue&&e<t){if("center"==n.textAlign)return Math.floor((t-e)/2);if("left"==n.textAlign)return 0;if("right"==n.textAlign)return Math.floor(t-e)}return 0}function a(t,e,n){for(var r=0;r<t.length;r++){var a,u=t[r],s=(0,l["default"])(e,u.options);a=s.displayValue?c(u.text,s,n):0;var f=u.data.length*s.width;u.width=Math.ceil(Math.max(a,f)),u.height=o(u,s),u.barcodePadding=i(a,f,s)}}function u(t){for(var e=0,n=0;n<t.length;n++)e+=t[n].width;return e}function s(t){for(var e=0,n=0;n<t.length;n++)t[n].height>e&&(e=t[n].height);return e}function c(t,e,n){var r;r="undefined"==typeof n?document.createElement("canvas").getContext("2d"):n,r.font=e.fontOptions+" "+e.fontSize+"px "+e.font;var o=r.measureText(t).width;return o}Object.defineProperty(e,"__esModule",{value:!0}),e.getTotalWidthOfEncodings=e.calculateEncodingAttributes=e.getBarcodePadding=e.getEncodingHeight=e.getMaximumHeightOfEncodings=void 0;var f=n(3),l=r(f);e.getMaximumHeightOfEncodings=s,e.getEncodingHeight=o,e.getBarcodePadding=i,e.calculateEncodingAttributes=a,e.getTotalWidthOfEncodings=u},function(t,e,n){"use strict";Object.defineProperty(e,"__esModule",{value:!0});var r=n(20),o=n(19),i=n(26),a=n(29),u=n(28),s=n(34),c=n(36),f=n(35),l=n(27);e["default"]={CODE39:r.CODE39,CODE128:o.CODE128,CODE128A:o.CODE128A,CODE128B:o.CODE128B,CODE128C:o.CODE128C,EAN13:i.EAN13,EAN8:i.EAN8,EAN5:i.EAN5,EAN2:i.EAN2,UPC:i.UPC,ITF14:a.ITF14,ITF:u.ITF,MSI:s.MSI,MSI10:s.MSI10,MSI11:s.MSI11,MSI1010:s.MSI1010,MSI1110:s.MSI1110,pharmacode:c.pharmacode,codabar:f.codabar,GenericBarcode:l.GenericBarcode}},function(t,e){"use strict";function n(t,e){if(!(t instanceof e))throw new TypeError("Cannot call a class as a function")}Object.defineProperty(e,"__esModule",{value:!0});var r=function(){function t(e){n(this,t),this.api=e}return t.prototype.handleCatch=function(t){if("InvalidInputException"!==t.name)throw t;if(this.api._options.valid===this.api._defaults.valid)throw t.message;this.api._options.valid(!1),this.api.render=function(){}},t.prototype.wrapBarcodeCall=function(t){try{var e=t.apply(void 0,arguments);return this.api._options.valid(!0),e}catch(n){return this.handleCatch(n),this.api}},t}();e["default"]=r},function(t,e){"use strict";function n(t){return t.marginTop=t.marginTop||t.margin,t.marginBottom=t.marginBottom||t.margin,t.marginRight=t.marginRight||t.margin,t.marginLeft=t.marginLeft||t.margin,t}Object.defineProperty(e,"__esModule",{value:!0}),e["default"]=n},function(t,e,n){"use strict";function r(t){return t&&t.__esModule?t:{"default":t}}function o(t){if("string"==typeof t)return i(t);if(Array.isArray(t)){for(var e=[],n=0;n<t.length;n++)e.push(o(t[n]));return e}if("undefined"!=typeof HTMLCanvasElement&&t instanceof HTMLImageElement)return a(t);if("undefined"!=typeof SVGElement&&t instanceof SVGElement)return{element:t,options:(0,c["default"])(t),renderer:l["default"].SVGRenderer};if("undefined"!=typeof HTMLCanvasElement&&t instanceof HTMLCanvasElement)return{element:t,options:(0,c["default"])(t),renderer:l["default"].CanvasRenderer};if(t&&t.getContext)return{element:t,renderer:l["default"].CanvasRenderer};if(t&&"object"===("undefined"==typeof t?"undefined":u(t))&&!t.nodeName)return{element:t,renderer:l["default"].ObjectRenderer};throw new p.InvalidElementException}function i(t){var e=document.querySelectorAll(t);if(0!==e.length){for(var n=[],r=0;r<e.length;r++)n.push(o(e[r]));return n}}function a(t){var e=document.createElement("canvas");return{element:e,options:(0,c["default"])(t),renderer:l["default"].CanvasRenderer,afterRender:function(){t.setAttribute("src",e.toDataURL())}}}Object.defineProperty(e,"__esModule",{value:!0});var u="function"==typeof Symbol&&"symbol"==typeof Symbol.iterator?function(t){return typeof t}:function(t){return t&&"function"==typeof Symbol&&t.constructor===Symbol?"symbol":typeof t},s=n(37),c=r(s),f=n(39),l=r(f),p=n(6);e["default"]=o},function(t,e){"use strict";function n(t){function e(t){if(Array.isArray(t))for(var r=0;r<t.length;r++)e(t[r]);else t.text=t.text||"",t.data=t.data||"",n.push(t)}var n=[];return e(t),n}Object.defineProperty(e,"__esModule",{value:!0}),e["default"]=n},function(t,e,n){"use strict";function r(t){return t&&t.__esModule?t:{"default":t}}function o(t,e){if(!(t instanceof e))throw new TypeError("Cannot call a class as a function")}function i(t,e){if(!t)throw new ReferenceError("this hasn't been initialised - super() hasn't been called");return!e||"object"!=typeof e&&"function"!=typeof e?t:e}function a(t,e){if("function"!=typeof e&&null!==e)throw new TypeError("Super expression must either be null or a function, not "+typeof e);t.prototype=Object.create(e&&e.prototype,{constructor:{value:t,enumerable:!1,writable:!0,configurable:!0}}),e&&(Object.setPrototypeOf?Object.setPrototypeOf(t,e):t.__proto__=e)}Object.defineProperty(e,"__esModule",{value:!0});var u=n(4),s=r(u),c=function(t){function e(n,r){return o(this,e),i(this,t.call(this,String.fromCharCode(208)+n,r))}return a(e,t),e.prototype.valid=function(){return this.data.search(/^[\x00-\x5F\xC8-\xCF]+$/)!==-1},e}(s["default"]);e["default"]=c},function(t,e,n){"use strict";function r(t){return t&&t.__esModule?t:{"default":t}}function o(t,e){if(!(t instanceof e))throw new TypeError("Cannot call a class as a function")}function i(t,e){if(!t)throw new ReferenceError("this hasn't been initialised - super() hasn't been called");return!e||"object"!=typeof e&&"function"!=typeof e?t:e}function a(t,e){if("function"!=typeof e&&null!==e)throw new TypeError("Super expression must either be null or a function, not "+typeof e);t.prototype=Object.create(e&&e.prototype,{constructor:{value:t,enumerable:!1,writable:!0,configurable:!0}}),e&&(Object.setPrototypeOf?Object.setPrototypeOf(t,e):t.__proto__=e)}Object.defineProperty(e,"__esModule",{value:!0});var u=n(4),s=r(u),c=function(t){function e(n,r){return o(this,e),i(this,t.call(this,String.fromCharCode(209)+n,r))}return a(e,t),e.prototype.valid=function(){return this.data.search(/^[\x20-\x7F\xC8-\xCF]+$/)!==-1},e}(s["default"]);e["default"]=c},function(t,e,n){"use strict";function r(t){return t&&t.__esModule?t:{"default":t}}function o(t,e){if(!(t instanceof e))throw new TypeError("Cannot call a class as a function")}function i(t,e){if(!t)throw new ReferenceError("this hasn't been initialised - super() hasn't been called");return!e||"object"!=typeof e&&"function"!=typeof e?t:e}function a(t,e){if("function"!=typeof e&&null!==e)throw new TypeError("Super expression must either be null or a function, not "+typeof e);t.prototype=Object.create(e&&e.prototype,{constructor:{value:t,enumerable:!1,writable:!0,configurable:!0}}),e&&(Object.setPrototypeOf?Object.setPrototypeOf(t,e):t.__proto__=e)}Object.defineProperty(e,"__esModule",{value:!0});var u=n(4),s=r(u),c=function(t){function e(n,r){return o(this,e),i(this,t.call(this,String.fromCharCode(210)+n,r))}return a(e,t),e.prototype.valid=function(){return this.data.search(/^(\xCF*[0-9]{2}\xCF*)+$/)!==-1},e}(s["default"]);e["default"]=c},function(t,e,n){"use strict";function r(t){return t&&t.__esModule?t:{"default":t}}function o(t,e){if(!(t instanceof e))throw new TypeError("Cannot call a class as a function")}function i(t,e){if(!t)throw new ReferenceError("this hasn't been initialised - super() hasn't been called");return!e||"object"!=typeof e&&"function"!=typeof e?t:e}function a(t,e){if("function"!=typeof e&&null!==e)throw new TypeError("Super expression must either be null or a function, not "+typeof e);t.prototype=Object.create(e&&e.prototype,{constructor:{value:t,enumerable:!1,writable:!0,configurable:!0}}),e&&(Object.setPrototypeOf?Object.setPrototypeOf(t,e):t.__proto__=e)}function u(t){var e,n=t.match(/^[\x00-\x5F\xC8-\xCF]*/)[0].length,r=t.match(/^[\x20-\x7F\xC8-\xCF]*/)[0].length,o=t.match(/^(\xCF*[0-9]{2}\xCF*)*/)[0].length;return e=o>=2?String.fromCharCode(210)+f(t):n>r?String.fromCharCode(208)+s(t):String.fromCharCode(209)+c(t),e=e.replace(/[\xCD\xCE]([^])[\xCD\xCE]/,function(t,e){return String.fromCharCode(203)+e})}function s(t){var e=t.match(/^([\x00-\x5F\xC8-\xCF]+?)(([0-9]{2}){2,})([^0-9]|$)/);if(e)return e[1]+String.fromCharCode(204)+f(t.substring(e[1].length));var n=t.match(/^[\x00-\x5F\xC8-\xCF]+/);return n[0].length===t.length?t:n[0]+String.fromCharCode(205)+c(t.substring(n[0].length))}function c(t){var e=t.match(/^([\x20-\x7F\xC8-\xCF]+?)(([0-9]{2}){2,})([^0-9]|$)/);if(e)return e[1]+String.fromCharCode(204)+f(t.substring(e[1].length));var n=t.match(/^[\x20-\x7F\xC8-\xCF]+/);return n[0].length===t.length?t:n[0]+String.fromCharCode(206)+s(t.substring(n[0].length))}function f(t){var e=t.match(/^(\xCF*[0-9]{2}\xCF*)+/)[0],n=e.length;if(n===t.length)return t;t=t.substring(n);var r=t.match(/^[\x00-\x5F\xC8-\xCF]*/)[0].length,o=t.match(/^[\x20-\x7F\xC8-\xCF]*/)[0].length;return r>=o?e+String.fromCharCode(206)+s(t):e+String.fromCharCode(205)+c(t)}Object.defineProperty(e,"__esModule",{value:!0});var l=n(4),p=r(l),h=function(t){function e(n,r){if(o(this,e),n.search(/^[\x00-\x7F\xC8-\xD3]+$/)!==-1)var a=i(this,t.call(this,u(n),r));else var a=i(this,t.call(this,n,r));return i(a)}return a(e,t),e}(p["default"]);e["default"]=h},function(t,e,n){"use strict";function r(t){return t&&t.__esModule?t:{"default":t}}Object.defineProperty(e,"__esModule",{value:!0}),e.CODE128C=e.CODE128B=e.CODE128A=e.CODE128=void 0;var o=n(18),i=r(o),a=n(15),u=r(a),s=n(16),c=r(s),f=n(17),l=r(f);e.CODE128=i["default"],e.CODE128A=u["default"],e.CODE128B=c["default"],e.CODE128C=l["default"]},function(t,e,n){"use strict";function r(t){return t&&t.__esModule?t:{"default":t}}function o(t,e){if(!(t instanceof e))throw new TypeError("Cannot call a class as a function")}function i(t,e){if(!t)throw new ReferenceError("this hasn't been initialised - super() hasn't been called");return!e||"object"!=typeof e&&"function"!=typeof e?t:e}function a(t,e){if("function"!=typeof e&&null!==e)throw new TypeError("Super expression must either be null or a function, not "+typeof e);t.prototype=Object.create(e&&e.prototype,{constructor:{value:t,enumerable:!1,writable:!0,configurable:!0}}),e&&(Object.setPrototypeOf?Object.setPrototypeOf(t,e):t.__proto__=e)}function u(t){return s(f(t))}function s(t){return b[t].toString(2)}function c(t){return y[t]}function f(t){return y.indexOf(t)}function l(t){for(var e=0,n=0;n<t.length;n++)e+=f(t[n]);return e%=43}Object.defineProperty(e,"__esModule",{value:!0}),e.CODE39=void 0;var p=n(0),h=r(p),d=function(t){function e(n,r){return o(this,e),n=n.toUpperCase(),r.mod43&&(n+=c(l(n))),i(this,t.call(this,n,r))}return a(e,t),e.prototype.encode=function(){for(var t=u("*"),e=0;e<this.data.length;e++)t+=u(this.data[e])+"0";return t+=u("*"),{data:t,text:this.text}},e.prototype.valid=function(){return this.data.search(/^[0-9A-Z\-\.\ \$\/\+\%]+$/)!==-1},e}(h["default"]),y=["0","1","2","3","4","5","6","7","8","9","A","B","C","D","E","F","G","H","I","J","K","L","M","N","O","P","Q","R","S","T","U","V","W","X","Y","Z","-","."," ","$","/","+","%","*"],b=[20957,29783,23639,30485,20951,29813,23669,20855,29789,23645,29975,23831,30533,22295,30149,24005,21623,29981,23837,22301,30023,23879,30545,22343,30161,24017,21959,30065,23921,22385,29015,18263,29141,17879,29045,18293,17783,29021,18269,17477,17489,17681,20753,35770];e.CODE39=d},function(t,e,n){"use strict";function r(t){return t&&t.__esModule?t:{"default":t}}function o(t,e){if(!(t instanceof e))throw new TypeError("Cannot call a class as a function")}function i(t,e){if(!t)throw new ReferenceError("this hasn't been initialised - super() hasn't been called");return!e||"object"!=typeof e&&"function"!=typeof e?t:e}function a(t,e){if("function"!=typeof e&&null!==e)throw new TypeError("Super expression must either be null or a function, not "+typeof e);t.prototype=Object.create(e&&e.prototype,{constructor:{value:t,enumerable:!1,writable:!0,configurable:!0}}),e&&(Object.setPrototypeOf?Object.setPrototypeOf(t,e):t.__proto__=e)}function u(t){var e,n=0;for(e=0;e<12;e+=2)n+=parseInt(t[e]);for(e=1;e<12;e+=2)n+=3*parseInt(t[e]);return(10-n%10)%10}Object.defineProperty(e,"__esModule",{value:!0});var s=n(1),c=r(s),f=n(0),l=r(f),p=function(t){function e(n,r){o(this,e),n.search(/^[0-9]{12}$/)!==-1&&(n+=u(n));var a=i(this,t.call(this,n,r));return!r.flat&&r.fontSize>10*r.width?a.fontSize=10*r.width:a.fontSize=r.fontSize,a.guardHeight=r.height+a.fontSize/2+r.textMargin,a.lastChar=r.lastChar,a}return a(e,t),e.prototype.valid=function(){return this.data.search(/^[0-9]{13}$/)!==-1&&this.data[12]==u(this.data)},e.prototype.encode=function(){return this.options.flat?this.flatEncoding():this.guardedEncoding()},e.prototype.getStructure=function(){return["LLLLLL","LLGLGG","LLGGLG","LLGGGL","LGLLGG","LGGLLG","LGGGLL","LGLGLG","LGLGGL","LGGLGL"]},e.prototype.guardedEncoding=function(){var t=new c["default"],e=[],n=this.getStructure()[this.data[0]],r=this.data.substr(1,6),o=this.data.substr(7,6);return this.options.displayValue&&e.push({data:"000000000000",text:this.text.substr(0,1),options:{textAlign:"left",fontSize:this.fontSize}}),e.push({data:"101",options:{height:this.guardHeight}}),e.push({data:t.encode(r,n),text:this.text.substr(1,6),options:{fontSize:this.fontSize}}),e.push({data:"01010",options:{height:this.guardHeight}}),e.push({data:t.encode(o,"RRRRRR"),text:this.text.substr(7,6),options:{fontSize:this.fontSize}}),e.push({data:"101",options:{height:this.guardHeight}}),this.options.lastChar&&this.options.displayValue&&(e.push({data:"00"}),e.push({data:"00000",text:this.options.lastChar,options:{fontSize:this.fontSize}})),e},e.prototype.flatEncoding=function(){var t=new c["default"],e="",n=this.getStructure()[this.data[0]];return e+="101",e+=t.encode(this.data.substr(1,6),n),e+="01010",e+=t.encode(this.data.substr(7,6),"RRRRRR"),e+="101",{data:e,text:this.text}},e}(l["default"]);e["default"]=p},function(t,e,n){"use strict";function r(t){return t&&t.__esModule?t:{"default":t}}function o(t,e){if(!(t instanceof e))throw new TypeError("Cannot call a class as a function")}function i(t,e){if(!t)throw new ReferenceError("this hasn't been initialised - super() hasn't been called");return!e||"object"!=typeof e&&"function"!=typeof e?t:e}function a(t,e){if("function"!=typeof e&&null!==e)throw new TypeError("Super expression must either be null or a function, not "+typeof e);t.prototype=Object.create(e&&e.prototype,{constructor:{value:t,enumerable:!1,writable:!0,configurable:!0}}),e&&(Object.setPrototypeOf?Object.setPrototypeOf(t,e):t.__proto__=e)}Object.defineProperty(e,"__esModule",{value:!0});var u=n(1),s=r(u),c=n(0),f=r(c),l=function(t){function e(n,r){o(this,e);var a=i(this,t.call(this,n,r));return a.structure=["LL","LG","GL","GG"],a}return a(e,t),e.prototype.valid=function(){return this.data.search(/^[0-9]{2}$/)!==-1},e.prototype.encode=function(){var t=new s["default"],e=this.structure[parseInt(this.data)%4],n="1011";return n+=t.encode(this.data,e,"01"),{data:n,text:this.text}},e}(f["default"]);e["default"]=l},function(t,e,n){"use strict";function r(t){return t&&t.__esModule?t:{"default":t}}function o(t,e){if(!(t instanceof e))throw new TypeError("Cannot call a class as a function")}function i(t,e){if(!t)throw new ReferenceError("this hasn't been initialised - super() hasn't been called");return!e||"object"!=typeof e&&"function"!=typeof e?t:e}function a(t,e){if("function"!=typeof e&&null!==e)throw new TypeError("Super expression must either be null or a function, not "+typeof e);t.prototype=Object.create(e&&e.prototype,{constructor:{value:t,enumerable:!1,writable:!0,configurable:!0}}),e&&(Object.setPrototypeOf?Object.setPrototypeOf(t,e):t.__proto__=e)}Object.defineProperty(e,"__esModule",{value:!0});var u=n(1),s=r(u),c=n(0),f=r(c),l=function(t){function e(n,r){o(this,e);var a=i(this,t.call(this,n,r));return a.structure=["GGLLL","GLGLL","GLLGL","GLLLG","LGGLL","LLGGL","LLLGG","LGLGL","LGLLG","LLGLG"],a}return a(e,t),e.prototype.valid=function(){return this.data.search(/^[0-9]{5}$/)!==-1},e.prototype.encode=function(){var t=new s["default"],e=this.checksum(),n="1011";return n+=t.encode(this.data,this.structure[e],"01"),{data:n,text:this.text}},e.prototype.checksum=function(){var t=0;return t+=3*parseInt(this.data[0]),t+=9*parseInt(this.data[1]),t+=3*parseInt(this.data[2]),t+=9*parseInt(this.data[3]),t+=3*parseInt(this.data[4]),t%10},e}(f["default"]);e["default"]=l},function(t,e,n){"use strict";function r(t){return t&&t.__esModule?t:{"default":t}}function o(t,e){if(!(t instanceof e))throw new TypeError("Cannot call a class as a function")}function i(t,e){if(!t)throw new ReferenceError("this hasn't been initialised - super() hasn't been called");return!e||"object"!=typeof e&&"function"!=typeof e?t:e}function a(t,e){if("function"!=typeof e&&null!==e)throw new TypeError("Super expression must either be null or a function, not "+typeof e);t.prototype=Object.create(e&&e.prototype,{constructor:{value:t,enumerable:!1,writable:!0,configurable:!0}}),e&&(Object.setPrototypeOf?Object.setPrototypeOf(t,e):t.__proto__=e)}function u(t){var e,n=0;for(e=0;e<7;e+=2)n+=3*parseInt(t[e]);for(e=1;e<7;e+=2)n+=parseInt(t[e]);return(10-n%10)%10}Object.defineProperty(e,"__esModule",{value:!0});var s=n(1),c=r(s),f=n(0),l=r(f),p=function(t){function e(n,r){return o(this,e),n.search(/^[0-9]{7}$/)!==-1&&(n+=u(n)),i(this,t.call(this,n,r))}return a(e,t),e.prototype.valid=function(){return this.data.search(/^[0-9]{8}$/)!==-1&&this.data[7]==u(this.data)},e.prototype.encode=function(){var t=new c["default"],e="",n=this.data.substr(0,4),r=this.data.substr(4,4);return e+=t.startBin,e+=t.encode(n,"LLLL"),e+=t.middleBin,e+=t.encode(r,"RRRR"),e+=t.endBin,{data:e,text:this.text}},e}(l["default"]);e["default"]=p},function(t,e,n){"use strict";function r(t){return t&&t.__esModule?t:{"default":t}}function o(t,e){if(!(t instanceof e))throw new TypeError("Cannot call a class as a function")}function i(t,e){if(!t)throw new ReferenceError("this hasn't been initialised - super() hasn't been called");return!e||"object"!=typeof e&&"function"!=typeof e?t:e}function a(t,e){if("function"!=typeof e&&null!==e)throw new TypeError("Super expression must either be null or a function, not "+typeof e);t.prototype=Object.create(e&&e.prototype,{constructor:{value:t,enumerable:!1,writable:!0,configurable:!0}}),e&&(Object.setPrototypeOf?Object.setPrototypeOf(t,e):t.__proto__=e)}function u(t){var e,n=0;for(e=1;e<11;e+=2)n+=parseInt(t[e]);for(e=0;e<11;e+=2)n+=3*parseInt(t[e]);return(10-n%10)%10}Object.defineProperty(e,"__esModule",{value:!0});var s=n(1),c=r(s),f=n(0),l=r(f),p=function(t){function e(n,r){o(this,e),n.search(/^[0-9]{11}$/)!==-1&&(n+=u(n));var a=i(this,t.call(this,n,r));return a.displayValue=r.displayValue,r.fontSize>10*r.width?a.fontSize=10*r.width:a.fontSize=r.fontSize,a.guardHeight=r.height+a.fontSize/2+r.textMargin,a}return a(e,t),e.prototype.valid=function(){return this.data.search(/^[0-9]{12}$/)!==-1&&this.data[11]==u(this.data)},e.prototype.encode=function(){return this.options.flat?this.flatEncoding():this.guardedEncoding()},e.prototype.flatEncoding=function(){var t=new c["default"],e="";return e+="101",e+=t.encode(this.data.substr(0,6),"LLLLLL"),e+="01010",e+=t.encode(this.data.substr(6,6),"RRRRRR"),e+="101",{data:e,text:this.text}},e.prototype.guardedEncoding=function(){var t=new c["default"],e=[];return this.displayValue&&e.push({data:"00000000",text:this.text.substr(0,1),options:{textAlign:"left",fontSize:this.fontSize}}),e.push({data:"101"+t.encode(this.data[0],"L"),options:{height:this.guardHeight}}),e.push({data:t.encode(this.data.substr(1,5),"LLLLL"),text:this.text.substr(1,5),options:{fontSize:this.fontSize}}),e.push({data:"01010",options:{height:this.guardHeight}}),e.push({data:t.encode(this.data.substr(6,5),"RRRRR"),text:this.text.substr(6,5),options:{fontSize:this.fontSize}}),e.push({data:t.encode(this.data[11],"R")+"101",options:{height:this.guardHeight}}),this.displayValue&&e.push({data:"00000000",text:this.text.substr(11,1),options:{textAlign:"right",fontSize:this.fontSize}}),e},e}(l["default"]);e["default"]=p},function(t,e,n){"use strict";function r(t){return t&&t.__esModule?t:{"default":t}}Object.defineProperty(e,"__esModule",{value:!0}),e.UPC=e.EAN2=e.EAN5=e.EAN8=e.EAN13=void 0;var o=n(21),i=r(o),a=n(24),u=r(a),s=n(23),c=r(s),f=n(22),l=r(f),p=n(25),h=r(p);e.EAN13=i["default"],e.EAN8=u["default"],e.EAN5=c["default"],e.EAN2=l["default"],e.UPC=h["default"]},function(t,e,n){"use strict";function r(t){return t&&t.__esModule?t:{"default":t}}function o(t,e){if(!(t instanceof e))throw new TypeError("Cannot call a class as a function")}function i(t,e){if(!t)throw new ReferenceError("this hasn't been initialised - super() hasn't been called");return!e||"object"!=typeof e&&"function"!=typeof e?t:e}function a(t,e){if("function"!=typeof e&&null!==e)throw new TypeError("Super expression must either be null or a function, not "+typeof e);t.prototype=Object.create(e&&e.prototype,{constructor:{value:t,enumerable:!1,writable:!0,configurable:!0}}),e&&(Object.setPrototypeOf?Object.setPrototypeOf(t,e):t.__proto__=e)}Object.defineProperty(e,"__esModule",{value:!0}),e.GenericBarcode=void 0;var u=n(0),s=r(u),c=function(t){function e(n,r){return o(this,e),i(this,t.call(this,n,r))}return a(e,t),e.prototype.encode=function(){return{data:"10101010101010101010101010101010101010101",text:this.text}},e.prototype.valid=function(){return!0},e}(s["default"]);e.GenericBarcode=c},function(t,e,n){"use strict";function r(t){return t&&t.__esModule?t:{"default":t}}function o(t,e){if(!(t instanceof e))throw new TypeError("Cannot call a class as a function")}function i(t,e){if(!t)throw new ReferenceError("this hasn't been initialised - super() hasn't been called");return!e||"object"!=typeof e&&"function"!=typeof e?t:e}function a(t,e){if("function"!=typeof e&&null!==e)throw new TypeError("Super expression must either be null or a function, not "+typeof e);t.prototype=Object.create(e&&e.prototype,{constructor:{value:t,enumerable:!1,writable:!0,configurable:!0}}),e&&(Object.setPrototypeOf?Object.setPrototypeOf(t,e):t.__proto__=e)}Object.defineProperty(e,"__esModule",{value:!0}),e.ITF=void 0;var u=n(0),s=r(u),c=function(t){function e(n,r){o(this,e);var a=i(this,t.call(this,n,r));return a.binaryRepresentation={0:"00110",1:"10001",2:"01001",3:"11000",4:"00101",5:"10100",6:"01100",7:"00011",8:"10010",9:"01010"},a}return a(e,t),e.prototype.valid=function(){return this.data.search(/^([0-9]{2})+$/)!==-1},e.prototype.encode=function(){for(var t="1010",e=0;e<this.data.length;e+=2)t+=this.calculatePair(this.data.substr(e,2));return t+="11101",{data:t,text:this.text}},e.prototype.calculatePair=function(t){for(var e="",n=this.binaryRepresentation[t[0]],r=this.binaryRepresentation[t[1]],o=0;o<5;o++)e+="1"==n[o]?"111":"1",e+="1"==r[o]?"000":"0";return e},e}(s["default"]);e.ITF=c},function(t,e,n){"use strict";function r(t){return t&&t.__esModule?t:{"default":t}}function o(t,e){if(!(t instanceof e))throw new TypeError("Cannot call a class as a function")}function i(t,e){if(!t)throw new ReferenceError("this hasn't been initialised - super() hasn't been called");return!e||"object"!=typeof e&&"function"!=typeof e?t:e}function a(t,e){
if("function"!=typeof e&&null!==e)throw new TypeError("Super expression must either be null or a function, not "+typeof e);t.prototype=Object.create(e&&e.prototype,{constructor:{value:t,enumerable:!1,writable:!0,configurable:!0}}),e&&(Object.setPrototypeOf?Object.setPrototypeOf(t,e):t.__proto__=e)}function u(t){for(var e=0,n=0;n<13;n++)e+=parseInt(t[n])*(3-n%2*2);return 10*Math.ceil(e/10)-e}Object.defineProperty(e,"__esModule",{value:!0}),e.ITF14=void 0;var s=n(0),c=r(s),f=function(t){function e(n,r){o(this,e),n.search(/^[0-9]{13}$/)!==-1&&(n+=u(n));var a=i(this,t.call(this,n,r));return a.binaryRepresentation={0:"00110",1:"10001",2:"01001",3:"11000",4:"00101",5:"10100",6:"01100",7:"00011",8:"10010",9:"01010"},a}return a(e,t),e.prototype.valid=function(){return this.data.search(/^[0-9]{14}$/)!==-1&&this.data[13]==u(this.data)},e.prototype.encode=function(){for(var t="1010",e=0;e<14;e+=2)t+=this.calculatePair(this.data.substr(e,2));return t+="11101",{data:t,text:this.text}},e.prototype.calculatePair=function(t){for(var e="",n=this.binaryRepresentation[t[0]],r=this.binaryRepresentation[t[1]],o=0;o<5;o++)e+="1"==n[o]?"111":"1",e+="1"==r[o]?"000":"0";return e},e}(c["default"]);e.ITF14=f},function(t,e,n){"use strict";function r(t){return t&&t.__esModule?t:{"default":t}}function o(t,e){if(!(t instanceof e))throw new TypeError("Cannot call a class as a function")}function i(t,e){if(!t)throw new ReferenceError("this hasn't been initialised - super() hasn't been called");return!e||"object"!=typeof e&&"function"!=typeof e?t:e}function a(t,e){if("function"!=typeof e&&null!==e)throw new TypeError("Super expression must either be null or a function, not "+typeof e);t.prototype=Object.create(e&&e.prototype,{constructor:{value:t,enumerable:!1,writable:!0,configurable:!0}}),e&&(Object.setPrototypeOf?Object.setPrototypeOf(t,e):t.__proto__=e)}Object.defineProperty(e,"__esModule",{value:!0});var u=n(2),s=r(u),c=n(5),f=function(t){function e(n,r){return o(this,e),i(this,t.call(this,n+(0,c.mod10)(n),r))}return a(e,t),e}(s["default"]);e["default"]=f},function(t,e,n){"use strict";function r(t){return t&&t.__esModule?t:{"default":t}}function o(t,e){if(!(t instanceof e))throw new TypeError("Cannot call a class as a function")}function i(t,e){if(!t)throw new ReferenceError("this hasn't been initialised - super() hasn't been called");return!e||"object"!=typeof e&&"function"!=typeof e?t:e}function a(t,e){if("function"!=typeof e&&null!==e)throw new TypeError("Super expression must either be null or a function, not "+typeof e);t.prototype=Object.create(e&&e.prototype,{constructor:{value:t,enumerable:!1,writable:!0,configurable:!0}}),e&&(Object.setPrototypeOf?Object.setPrototypeOf(t,e):t.__proto__=e)}Object.defineProperty(e,"__esModule",{value:!0});var u=n(2),s=r(u),c=n(5),f=function(t){function e(n,r){return o(this,e),n+=(0,c.mod10)(n),n+=(0,c.mod10)(n),i(this,t.call(this,n,r))}return a(e,t),e}(s["default"]);e["default"]=f},function(t,e,n){"use strict";function r(t){return t&&t.__esModule?t:{"default":t}}function o(t,e){if(!(t instanceof e))throw new TypeError("Cannot call a class as a function")}function i(t,e){if(!t)throw new ReferenceError("this hasn't been initialised - super() hasn't been called");return!e||"object"!=typeof e&&"function"!=typeof e?t:e}function a(t,e){if("function"!=typeof e&&null!==e)throw new TypeError("Super expression must either be null or a function, not "+typeof e);t.prototype=Object.create(e&&e.prototype,{constructor:{value:t,enumerable:!1,writable:!0,configurable:!0}}),e&&(Object.setPrototypeOf?Object.setPrototypeOf(t,e):t.__proto__=e)}Object.defineProperty(e,"__esModule",{value:!0});var u=n(2),s=r(u),c=n(5),f=function(t){function e(n,r){return o(this,e),i(this,t.call(this,n+(0,c.mod11)(n),r))}return a(e,t),e}(s["default"]);e["default"]=f},function(t,e,n){"use strict";function r(t){return t&&t.__esModule?t:{"default":t}}function o(t,e){if(!(t instanceof e))throw new TypeError("Cannot call a class as a function")}function i(t,e){if(!t)throw new ReferenceError("this hasn't been initialised - super() hasn't been called");return!e||"object"!=typeof e&&"function"!=typeof e?t:e}function a(t,e){if("function"!=typeof e&&null!==e)throw new TypeError("Super expression must either be null or a function, not "+typeof e);t.prototype=Object.create(e&&e.prototype,{constructor:{value:t,enumerable:!1,writable:!0,configurable:!0}}),e&&(Object.setPrototypeOf?Object.setPrototypeOf(t,e):t.__proto__=e)}Object.defineProperty(e,"__esModule",{value:!0});var u=n(2),s=r(u),c=n(5),f=function(t){function e(n,r){return o(this,e),n+=(0,c.mod11)(n),n+=(0,c.mod10)(n),i(this,t.call(this,n,r))}return a(e,t),e}(s["default"]);e["default"]=f},function(t,e,n){"use strict";function r(t){return t&&t.__esModule?t:{"default":t}}Object.defineProperty(e,"__esModule",{value:!0}),e.MSI1110=e.MSI1010=e.MSI11=e.MSI10=e.MSI=void 0;var o=n(2),i=r(o),a=n(30),u=r(a),s=n(32),c=r(s),f=n(31),l=r(f),p=n(33),h=r(p);e.MSI=i["default"],e.MSI10=u["default"],e.MSI11=c["default"],e.MSI1010=l["default"],e.MSI1110=h["default"]},function(t,e,n){"use strict";function r(t){return t&&t.__esModule?t:{"default":t}}function o(t,e){if(!(t instanceof e))throw new TypeError("Cannot call a class as a function")}function i(t,e){if(!t)throw new ReferenceError("this hasn't been initialised - super() hasn't been called");return!e||"object"!=typeof e&&"function"!=typeof e?t:e}function a(t,e){if("function"!=typeof e&&null!==e)throw new TypeError("Super expression must either be null or a function, not "+typeof e);t.prototype=Object.create(e&&e.prototype,{constructor:{value:t,enumerable:!1,writable:!0,configurable:!0}}),e&&(Object.setPrototypeOf?Object.setPrototypeOf(t,e):t.__proto__=e)}Object.defineProperty(e,"__esModule",{value:!0}),e.codabar=void 0;var u=n(0),s=r(u),c=function(t){function e(n,r){o(this,e),0===n.search(/^[0-9\-\$\:\.\+\/]+$/)&&(n="A"+n+"A");var a=i(this,t.call(this,n.toUpperCase(),r));return a.text=a.options.text||a.text.replace(/[A-D]/g,""),a}return a(e,t),e.prototype.valid=function(){return this.data.search(/^[A-D][0-9\-\$\:\.\+\/]+[A-D]$/)!==-1},e.prototype.encode=function(){for(var t=[],e=this.getEncodings(),n=0;n<this.data.length;n++)t.push(e[this.data.charAt(n)]),n!==this.data.length-1&&t.push("0");return{text:this.text,data:t.join("")}},e.prototype.getEncodings=function(){return{0:"101010011",1:"101011001",2:"101001011",3:"110010101",4:"101101001",5:"110101001",6:"100101011",7:"100101101",8:"100110101",9:"110100101","-":"101001101",$:"101100101",":":"1101011011","/":"1101101011",".":"1101101101","+":"101100110011",A:"1011001001",B:"1010010011",C:"1001001011",D:"1010011001"}},e}(s["default"]);e.codabar=c},function(t,e,n){"use strict";function r(t){return t&&t.__esModule?t:{"default":t}}function o(t,e){if(!(t instanceof e))throw new TypeError("Cannot call a class as a function")}function i(t,e){if(!t)throw new ReferenceError("this hasn't been initialised - super() hasn't been called");return!e||"object"!=typeof e&&"function"!=typeof e?t:e}function a(t,e){if("function"!=typeof e&&null!==e)throw new TypeError("Super expression must either be null or a function, not "+typeof e);t.prototype=Object.create(e&&e.prototype,{constructor:{value:t,enumerable:!1,writable:!0,configurable:!0}}),e&&(Object.setPrototypeOf?Object.setPrototypeOf(t,e):t.__proto__=e)}Object.defineProperty(e,"__esModule",{value:!0}),e.pharmacode=void 0;var u=n(0),s=r(u),c=function(t){function e(n,r){o(this,e);var a=i(this,t.call(this,n,r));return a.number=parseInt(n,10),a}return a(e,t),e.prototype.encode=function(){for(var t=this.number,e="";!isNaN(t)&&0!=t;)t%2===0?(e="11100"+e,t=(t-2)/2):(e="100"+e,t=(t-1)/2);return e=e.slice(0,-2),{data:e,text:this.text}},e.prototype.valid=function(){return this.number>=3&&this.number<=131070},e}(s["default"]);e.pharmacode=c},function(t,e,n){"use strict";function r(t){return t&&t.__esModule?t:{"default":t}}function o(t){var e={};for(var n in s["default"])s["default"].hasOwnProperty(n)&&(t.hasAttribute("jsbarcode-"+n.toLowerCase())&&(e[n]=t.getAttribute("jsbarcode-"+n.toLowerCase())),t.hasAttribute("data-"+n.toLowerCase())&&(e[n]=t.getAttribute("data-"+n.toLowerCase())));return e.value=t.getAttribute("jsbarcode-value")||t.getAttribute("data-value"),e=(0,a["default"])(e)}Object.defineProperty(e,"__esModule",{value:!0});var i=n(7),a=r(i),u=n(8),s=r(u);e["default"]=o},function(t,e,n){"use strict";function r(t){return t&&t.__esModule?t:{"default":t}}function o(t,e){if(!(t instanceof e))throw new TypeError("Cannot call a class as a function")}Object.defineProperty(e,"__esModule",{value:!0});var i=n(3),a=r(i),u=n(9),s=function(){function t(e,n,r){o(this,t),this.canvas=e,this.encodings=n,this.options=r}return t.prototype.render=function(){if(!this.canvas.getContext)throw new Error("The browser does not support canvas.");this.prepareCanvas();for(var t=0;t<this.encodings.length;t++){var e=(0,a["default"])(this.options,this.encodings[t].options);this.drawCanvasBarcode(e,this.encodings[t]),this.drawCanvasText(e,this.encodings[t]),this.moveCanvasDrawing(this.encodings[t])}this.restoreCanvas()},t.prototype.prepareCanvas=function(){var t=this.canvas.getContext("2d");t.save(),(0,u.calculateEncodingAttributes)(this.encodings,this.options,t);var e=(0,u.getTotalWidthOfEncodings)(this.encodings),n=(0,u.getMaximumHeightOfEncodings)(this.encodings);this.canvas.width=e+this.options.marginLeft+this.options.marginRight,this.canvas.height=n,t.clearRect(0,0,this.canvas.width,this.canvas.height),this.options.background&&(t.fillStyle=this.options.background,t.fillRect(0,0,this.canvas.width,this.canvas.height)),t.translate(this.options.marginLeft,0)},t.prototype.drawCanvasBarcode=function(t,e){var n,r=this.canvas.getContext("2d"),o=e.data;n="top"==t.textPosition?t.marginTop+t.fontSize+t.textMargin:t.marginTop,r.fillStyle=t.lineColor;for(var i=0;i<o.length;i++){var a=i*t.width+e.barcodePadding;"1"===o[i]?r.fillRect(a,n,t.width,t.height):o[i]&&r.fillRect(a,n,t.width,t.height*o[i])}},t.prototype.drawCanvasText=function(t,e){var n=this.canvas.getContext("2d"),r=t.fontOptions+" "+t.fontSize+"px "+t.font;if(t.displayValue){var o,i;i="top"==t.textPosition?t.marginTop+t.fontSize-t.textMargin:t.height+t.textMargin+t.marginTop+t.fontSize,n.font=r,"left"==t.textAlign||e.barcodePadding>0?(o=0,n.textAlign="left"):"right"==t.textAlign?(o=e.width-1,n.textAlign="right"):(o=e.width/2,n.textAlign="center"),n.fillText(e.text,o,i)}},t.prototype.moveCanvasDrawing=function(t){var e=this.canvas.getContext("2d");e.translate(t.width,0)},t.prototype.restoreCanvas=function(){var t=this.canvas.getContext("2d");t.restore()},t}();e["default"]=s},function(t,e,n){"use strict";function r(t){return t&&t.__esModule?t:{"default":t}}Object.defineProperty(e,"__esModule",{value:!0});var o=n(38),i=r(o),a=n(41),u=r(a),s=n(40),c=r(s);e["default"]={CanvasRenderer:i["default"],SVGRenderer:u["default"],ObjectRenderer:c["default"]}},function(t,e){"use strict";function n(t,e){if(!(t instanceof e))throw new TypeError("Cannot call a class as a function")}Object.defineProperty(e,"__esModule",{value:!0});var r=function(){function t(e,r,o){n(this,t),this.object=e,this.encodings=r,this.options=o}return t.prototype.render=function(){this.object.encodings=this.encodings},t}();e["default"]=r},function(t,e,n){"use strict";function r(t){return t&&t.__esModule?t:{"default":t}}function o(t,e){if(!(t instanceof e))throw new TypeError("Cannot call a class as a function")}function i(t,e,n){var r=document.createElementNS(l,"g");return r.setAttribute("transform","translate("+t+", "+e+")"),n.appendChild(r),r}function a(t,e){t.setAttribute("style","fill:"+e.lineColor+";")}function u(t,e,n,r,o){var i=document.createElementNS(l,"rect");return i.setAttribute("x",t),i.setAttribute("y",e),i.setAttribute("width",n),i.setAttribute("height",r),o.appendChild(i),i}Object.defineProperty(e,"__esModule",{value:!0});var s=n(3),c=r(s),f=n(9),l="http://www.w3.org/2000/svg",p=function(){function t(e,n,r){o(this,t),this.svg=e,this.encodings=n,this.options=r}return t.prototype.render=function(){var t=this.options.marginLeft;this.prepareSVG();for(var e=0;e<this.encodings.length;e++){var n=this.encodings[e],r=(0,c["default"])(this.options,n.options),o=i(t,r.marginTop,this.svg);a(o,r),this.drawSvgBarcode(o,r,n),this.drawSVGText(o,r,n),t+=n.width}},t.prototype.prepareSVG=function(){for(;this.svg.firstChild;)this.svg.removeChild(this.svg.firstChild);(0,f.calculateEncodingAttributes)(this.encodings,this.options);var t=(0,f.getTotalWidthOfEncodings)(this.encodings),e=(0,f.getMaximumHeightOfEncodings)(this.encodings),n=t+this.options.marginLeft+this.options.marginRight;this.setSvgAttributes(n,e),this.options.background&&u(0,0,n,e,this.svg).setAttribute("style","fill:"+this.options.background+";")},t.prototype.drawSvgBarcode=function(t,e,n){var r,o=n.data;r="top"==e.textPosition?e.fontSize+e.textMargin:0;for(var i=0,a=0,s=0;s<o.length;s++)a=s*e.width+n.barcodePadding,"1"===o[s]?i++:i>0&&(u(a-e.width*i,r,e.width*i,e.height,t),i=0);i>0&&u(a-e.width*(i-1),r,e.width*i,e.height,t)},t.prototype.drawSVGText=function(t,e,n){var r=document.createElementNS(l,"text");if(e.displayValue){var o,i;r.setAttribute("style","font:"+e.fontOptions+" "+e.fontSize+"px "+e.font),i="top"==e.textPosition?e.fontSize-e.textMargin:e.height+e.textMargin+e.fontSize,"left"==e.textAlign||n.barcodePadding>0?(o=0,r.setAttribute("text-anchor","start")):"right"==e.textAlign?(o=n.width-1,r.setAttribute("text-anchor","end")):(o=n.width/2,r.setAttribute("text-anchor","middle")),r.setAttribute("x",o),r.setAttribute("y",i),r.appendChild(document.createTextNode(n.text)),t.appendChild(r)}},t.prototype.setSvgAttributes=function(t,e){var n=this.svg;n.setAttribute("width",t+"px"),n.setAttribute("height",e+"px"),n.setAttribute("x","0px"),n.setAttribute("y","0px"),n.setAttribute("viewBox","0 0 "+t+" "+e),n.setAttribute("xmlns",l),n.setAttribute("version","1.1"),n.style.transform="translate(0,0)"},t}();e["default"]=p},function(t,e,n){"use strict";function r(t){return t&&t.__esModule?t:{"default":t}}function o(t,e){E.prototype[e]=E.prototype[e.toUpperCase()]=E.prototype[e.toLowerCase()]=function(n,r){var o=this;return o._errorHandler.wrapBarcodeCall(function(){r.text="undefined"==typeof r.text?void 0:""+r.text;var a=(0,l["default"])(o._options,r);a=(0,_["default"])(a);var u=t[e],s=i(n,u,a);return o._encodings.push(s),o})}}function i(t,e,n){t=""+t;var r=new e(t,n);if(!r.valid())throw new m.InvalidInputException(r.constructor.name,t);var o=r.encode();o=(0,h["default"])(o);for(var i=0;i<o.length;i++)o[i].options=(0,l["default"])(n,o[i].options);return o}function a(){return c["default"].CODE128?"CODE128":Object.keys(c["default"])[0]}function u(t,e,n){e=(0,h["default"])(e);for(var r=0;r<e.length;r++)e[r].options=(0,l["default"])(n,e[r].options),(0,y["default"])(e[r].options);(0,y["default"])(n);var o=t.renderer,i=new o(t.element,e,n);i.render(),t.afterRender&&t.afterRender()}var s=n(10),c=r(s),f=n(3),l=r(f),p=n(14),h=r(p),d=n(12),y=r(d),b=n(13),g=r(b),v=n(7),_=r(v),w=n(11),x=r(w),m=n(6),O=n(8),C=r(O),E=function(){},j=function(t,e,n){var r=new E;if("undefined"==typeof t)throw Error("No element to render on was provided.");return r._renderProperties=(0,g["default"])(t),r._encodings=[],r._options=C["default"],r._errorHandler=new x["default"](r),"undefined"!=typeof e&&(n=n||{},n.format||(n.format=a()),r.options(n)[n.format](e,n).render()),r};j.getModule=function(t){return c["default"][t]};for(var P in c["default"])c["default"].hasOwnProperty(P)&&o(c["default"],P);E.prototype.options=function(t){return this._options=(0,l["default"])(this._options,t),this},E.prototype.blank=function(t){var e="0".repeat(t);return this._encodings.push({data:e}),this},E.prototype.init=function(){if(this._renderProperties){Array.isArray(this._renderProperties)||(this._renderProperties=[this._renderProperties]);var t;for(var e in this._renderProperties){t=this._renderProperties[e];var n=(0,l["default"])(this._options,t.options);"auto"==n.format&&(n.format=a()),this._errorHandler.wrapBarcodeCall(function(){var e=n.value,r=c["default"][n.format.toUpperCase()],o=i(e,r,n);u(t,o,n)})}}},E.prototype.render=function(){if(!this._renderProperties)throw new m.NoElementException;if(Array.isArray(this._renderProperties))for(var t=0;t<this._renderProperties.length;t++)u(this._renderProperties[t],this._encodings,this._options);else u(this._renderProperties,this._encodings,this._options);return this},E.prototype._defaults=C["default"],"undefined"!=typeof window&&(window.JsBarcode=j),"undefined"!=typeof jQuery&&(jQuery.fn.JsBarcode=function(t,e){var n=[];return jQuery(this).each(function(){n.push(this)}),j(n,t,e)}),t.exports=j}]);
